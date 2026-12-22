import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { DatabaseSync } from "node:sqlite";
const port = () =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
test("continuidad: caída, pendientes conservados, segunda copia, simulacro y cierre limpio", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pan-continuity-")),
    p = await port();
  let child;
  const start = async () => {
    child = spawn(
      process.execPath,
      [process.env.PAN_TEST_BUNDLE ? "runtime/server.cjs" : "index.js"],
      {
        env: {
          ...process.env,
          PAN_PORT: String(p),
          PAN_DATA_DIR: path.join(dir, "data"),
          PAN_MANAGED_BACKEND: "1",
        },
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    await new Promise((resolve, reject) => {
      child.stdout.once("data", resolve);
      child.once("error", reject);
      child.once("exit", (c) => reject(Error("Exit " + c)));
    });
  };
  const stop = async (clean) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    await new Promise((resolve) => {
      child.once("exit", resolve);
      if (clean) child.stdin.write("shutdown\n");
      else child.kill("SIGKILL");
    });
  };
  const api = async (route, body, status = 200) => {
    const r = await fetch(`http://127.0.0.1:${p}/api${route}`, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Pan-Client": "desktop",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const v = await r.json();
    assert.equal(r.status, status, JSON.stringify(v));
    return v;
  };
  try {
    await start();
    assert.equal((await api("/continuity")).lastInterruption, null);
    const product = await api("/products", {
      name: "Café",
      sku: "REC",
      price: 1200,
      stock: 10,
      vat: 21,
    });
    await api("/shifts/open", { opening: 0 });
    const sale = await api("/sales", {
      id: "sale-before-interruption",
      items: [{ id: product.id, qty: 1 }],
      mode: "internal",
      payment: "Efectivo",
      type: 11,
    });
    await stop(false);
    const db = new DatabaseSync(path.join(dir, "data", "pan.sqlite"));
    sale.status = "pending";
    sale.environment = "production";
    db.prepare("UPDATE records SET body=? WHERE kind=? AND id=?").run(
      JSON.stringify(sale),
      "sale",
      sale.id,
    );
    db.prepare("INSERT INTO records VALUES (?,?,?)").run(
      "printJob",
      "print-interrupted",
      JSON.stringify({
        id: "print-interrupted",
        status: "sending",
        printer: "Cocina",
        createdAt: new Date().toISOString(),
      }),
    );
    db.close();
    await start();
    const recovery = await api("/continuity");
    assert.ok(recovery.lastInterruption);
    assert.equal(recovery.pendingSales.length, 1);
    assert.equal(recovery.uncertainPrints[0].status, "uncertain");
    const state = await api("/state");
    assert.equal(state.sales.length, 1);
    assert.equal(state.products[0].stock, 9);
    assert.equal(state.sales[0].status, "pending");
    const before = JSON.stringify(state.sales);
    const settings = (await api("/backups")).settings;
    await api("/backups/settings", {
      ...settings,
      mirrorFolder: path.join(dir, "mirror"),
    });
    const backup = await api("/backups/create", {});
    assert.equal(backup.mirrorError, "");
    for (let i = 0; i < 100; i++) {
      if (!(await api("/backups")).settings.lastMirrorPending) break;
      await new Promise((r) => setTimeout(r, 20));
    }
    assert.equal((await api("/backups")).settings.lastMirrorError, "");
    const mirror = JSON.parse(
      await readFile(path.join(dir, "mirror", backup.name), "utf8"),
    );
    assert.equal(mirror.format, "pan-backup");
    const verified = await api("/backups/verify", { name: backup.name });
    assert.equal(verified.ok, true);
    assert.ok(verified.records > 0);
    assert.equal(JSON.stringify((await api("/state")).sales), before);
    const changed = { ...mirror, checksum: "bad" };
    const { verifyRecovery } = await import("./continuity.js");
    assert.throws(() => verifyRecovery(changed));
    const blocked=path.join(dir,"not-a-directory");
    await writeFile(blocked,"test");
    await api('/backups/settings',{...settings,mirrorFolder:blocked});
    const onlyPrimary=await api('/backups/create',{});
    for(let i=0;i<100;i++){if(!(await api('/backups')).settings.lastMirrorPending)break;await new Promise(r=>setTimeout(r,20));}
    assert.ok((await api('/backups')).settings.lastMirrorError);
    assert.equal((await api('/backups/verify',{name:onlyPrimary.name})).ok,true);
    await api("/continuity/acknowledge", {});
    assert.equal((await api("/state")).recovery.interrupted, false);
    const last = recovery.lastInterruption;
    await stop(true);
    await start();
    assert.equal((await api("/continuity")).lastInterruption, last);
  } finally {
    await stop(true);
    await rm(dir, { recursive: true, force: true });
  }
});
