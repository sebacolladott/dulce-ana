import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { DatabaseSync } from "node:sqlite";
import { createBackups } from "./backups.js";
import { digest, readBackup } from "./backup-format.js";
import { defaultTicket } from "./tickets.js";
const port = () =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
test("respaldos: revisar, restaurar, recuperar copia previa, archivo dañado y clientes obsoletos", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pan-backup-test-")),
    p = await port();
  let epoch = "";
  const child = spawn(
    process.execPath,
    [process.env.PAN_TEST_BUNDLE ? "runtime/server.cjs" : "index.js"],
    {
      env: { ...process.env, PAN_DATA_DIR: dir, PAN_PORT: String(p) },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  try {
    await new Promise((resolve, reject) => {
      child.stdout.once("data", resolve);
      child.once("error", reject);
      child.once("exit", (c) => reject(Error(String(c))));
    });
    const api = async (route, body, status = 200) => {
      const r = await fetch(`http://127.0.0.1:${p}/api${route}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Pan-Client": "desktop",
          "X-Pan-Epoch": epoch,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const value = await r.json();
      assert.equal(r.status, status, JSON.stringify(value));
      if (route === "/state") epoch = value.epoch || "";
      return value;
    };
    assert.equal((await api("/backups")).copies[0].reason, "automatic");
    const product = await api("/products", {
      name: "Café",
      sku: "CAFE",
      price: 2000,
      stock: 10,
      vat: 21,
    });
    await api("/cafe/tables", { id: "table-backup", name: "Mesa 1", seats: 2 });
    await api("/cafe/floor", {
      version: 0,
      rooms: ["Salón"],
      elements: [
        {
          id: "element-backup",
          kind: "table",
          tableId: "table-backup",
          x: 0,
          y: 0,
          width: 100,
          height: 100,
        },
      ],
    });
    await api("/cafe/orders", {
      id: "order-backup",
      kind: "table",
      tableId: "table-backup",
      guests: 1,
    });
    const copy = await api("/backups/create", {}),
      file = await api("/backups/download/" + copy.name);
    assert.equal(file.format, "pan-backup");
    assert.equal(
      file.payload.records.some((r) => r.kind === "network"),
      false,
    );
    const bad = structuredClone(file);
    bad.payload.records[0].body.name = "Dañado";
    await api("/backups/preview", { backup: bad }, 400);
    const malformed = structuredClone(file);
    malformed.payload.records.push({
      kind: "desktopClient",
      id: "main",
      body: { id: "main" },
    });
    malformed.checksum = digest(malformed.payload);
    await api("/backups/preview", { backup: malformed }, 400);
    await api("/products", { ...product, name: "Café actualizado" });
    let preview = await api("/backups/preview", { name: copy.name });
    await api("/products", {
      name: "Tostada",
      sku: "TOST",
      price: 1000,
      stock: 2,
      vat: 21,
    });
    await api(
      "/backups/restore",
      { token: preview.token, confirm: "RESTAURAR" },
      400,
    );
    preview = await api("/backups/preview", { backup: file });
    await api("/backups/restore", { token: preview.token, confirm: "si" }, 400);
    const result = await api("/backups/restore", {
      token: preview.token,
      confirm: "RESTAURAR",
    });
    const stale = await fetch(`http://127.0.0.1:${p}/api/products`, {
      method: "POST",
      headers: {
        "X-Pan-Client": "desktop",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...product, name: "No debe guardarse" }),
    });
    assert.equal(stale.status, 409);
    let state = await api("/state");
    assert.equal(state.products.length, 1);
    assert.equal(state.products[0].name, "Café");
    assert.equal(state.cafe.orders.length, 1);
    assert.equal(state.cafe.floor.elements.length, 1);
    const safety = await api("/backups/download/" + result.safety);
    assert.equal(
      safety.payload.records.filter((r) => r.kind === "product").length,
      2,
    );
    preview = await api("/backups/preview", { name: result.safety });
    await api("/backups/restore", {
      token: preview.token,
      confirm: "RESTAURAR",
    });
    state = await api("/state");
    assert.equal(state.products.length, 2);
    const legacy = await api("/export");
    assert.equal(
      (await api("/backups/preview", { backup: legacy })).counts.product,
      2,
    );
    await api("/shifts/open", { opening: 0 });
    await api("/backups/preview", { backup: file }, 400);
    await api("/shifts/close", { counted: 0 });
    const lan = await port();
    const network = await api("/network", { enabled: true, port: lan });
    const remote = await fetch(`http://127.0.0.1:${lan}/api/backups`, {
      headers: { "X-Pan-Client": "desktop", "X-Pan-Key": network.key },
    });
    assert.equal((await remote.json()).managed, false);
    const denied = await fetch(
      `http://127.0.0.1:${lan}/api/backups/download/${copy.name}`,
      { headers: { "X-Pan-Client": "desktop", "X-Pan-Key": network.key } },
    );
    assert.equal(denied.status, 403);
    assert.equal(
      JSON.parse(
        await readFile(path.join(dir, "backups", result.safety), "utf8"),
      ).format,
      "pan-backup",
    );
  } finally {
    if (child.exitCode === null)
      await new Promise((resolve) => {
        child.once("exit", resolve);
        child.kill();
      });
    await rm(dir, { recursive: true, force: true });
  }
});
test("respaldos automáticos: retención, persistencia y protección fiscal", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "pan-backup-unit-"));
  const db = new DatabaseSync(path.join(directory, "pan.sqlite"));
  db.exec(
    "CREATE TABLE records(kind TEXT,id TEXT,body TEXT,PRIMARY KEY(kind,id))",
  );
  const get = (kind, id) => {
    const row = db
      .prepare("SELECT body FROM records WHERE kind=? AND id=?")
      .get(kind, id);
    return row ? JSON.parse(row.body) : null;
  };
  const all = (kind) =>
    db
      .prepare("SELECT body FROM records WHERE kind=?")
      .all(kind)
      .map((r) => JSON.parse(r.body));
  const put = (kind, value) =>
    db
      .prepare("INSERT OR REPLACE INTO records VALUES (?,?,?)")
      .run(kind, value.id, JSON.stringify(value));
  const transaction = (fn) => {
    db.exec("BEGIN");
    try {
      fn();
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
  const routes = new Map(),
    app = {
      use() {},
      get(p, f) {
        routes.set("GET " + p, f);
      },
      post(p, f) {
        routes.set("POST " + p, f);
      },
    };
  const call = (route, body = {}) => {
    let value;
    routes.get(route)(
      { body },
      {
        json(v) {
          value = v;
        },
      },
    );
    return value;
  };
  let client = false;
  const service = createBackups(app, {
    db,
    directory,
    get,
    all,
    put,
    transaction,
    isClient: () => client,
    isEmitting: () => false,
    resetAuthentication() {},
  });
  try {
    put("config", {
      id: "main",
      name: "Prueba",
      cuit: "",
      regime: "monotributo",
      pos: 1,
    });
    for (const id of ["internal", "fiscal"])
      put("ticket", { ...defaultTicket, id });
    const now = Date.now();
    service.auto(now);
    let info = call("GET /api/backups");
    assert.equal(info.copies.length, 1);
    service.auto(now + 1000);
    assert.equal(call("GET /api/backups").copies.length, 1);
    const settings = { ...info.settings, retain: 7 };
    call("POST /api/backups/settings", settings);
    const manual = call("POST /api/backups/create");
    for (let i = 1; i <= 9; i++) service.auto(now + i * 25 * 3600000);
    info = call("GET /api/backups");
    assert.equal(info.copies.filter((c) => c.reason === "automatic").length, 7);
    assert.ok(info.copies.some((c) => c.name === manual.name));
    client = true;
    service.auto(now + 20 * 25 * 3600000);
    assert.equal(call("GET /api/backups").copies.length, 8);
    client = false;
    const before = JSON.parse(
      await readFile(path.join(directory, "backups", manual.name), "utf8"),
    );
    put("sale", {
      id: "fiscal-existing",
      status: "authorized",
      environment: "production",
    });
    assert.throws(
      () => call("POST /api/backups/preview", { backup: before }),
      /fiscales/,
    );
    db.prepare("DELETE FROM records WHERE kind=?").run("sale");
    const preview = call("POST /api/backups/preview", { backup: before });
    // A failing insert must roll back every deletion and keep the pre-restore copy.
    db.exec(
      "CREATE TRIGGER fail_restore BEFORE INSERT ON records WHEN NEW.kind='config' BEGIN SELECT RAISE(ABORT,'test rollback'); END",
    );
    assert.throws(
      () =>
        call("POST /api/backups/restore", {
          token: preview.token,
          confirm: "RESTAURAR",
        }),
      /test rollback/,
    );
    assert.equal(get("config", "main").name, "Prueba");
    assert.ok(
      call("GET /api/backups").copies.some((c) => c.reason === "safety"),
    );
    assert.equal(readBackup(before).records.length, 3);
  } finally {
    service.close();
    db.close();
    await rm(directory, { recursive: true, force: true });
  }
});
