import { mirrorCopy } from "./mirror-copy.js";
import { verifyRecovery } from "./continuity.js";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { assert } from "./domain.js";
import {
  backupKinds,
  digest,
  readBackup,
  backupSummary,
} from "./backup-format.js";
export function createBackups(
  app,
  {
    db,
    directory,
    get,
    all,
    put,
    transaction,
    isEmitting,
    isClient,
    resetAuthentication,
  },
) {
  const defaults = {
    id: "main",
    enabled: true,
    intervalHours: 24,
    retain: 30,
    folder: path.resolve(directory, "backups"),
    lastAutomatic: null,
    lastError: "",
    mirrorFolder: "",
    lastMirrorError: "",
    lastMirrorAt: null,
  };
  let timer;
  let cancelMirror;
  let mirrorBusy = false;
  let mirrorMissed = false;
  const previews = new Map();
  const settings = () => ({ ...defaults, ...get("backupSettings", "main") });
  if (get("backupSettings", "main")?.lastMirrorPending)
    put("backupSettings", {
      ...settings(),
      lastMirrorPending: false,
      lastMirrorError:
        "La segunda copia quedó sin confirmar tras el cierre. Creá una nueva copia.",
    });
  const rows = () =>
    db
      .prepare("SELECT kind,id,body FROM records ORDER BY rowid")
      .all()
      .filter((r) => backupKinds.includes(r.kind))
      .map((r) => ({ ...r, body: JSON.parse(r.body) }));
  const epoch = () => get("dataEpoch", "main")?.value || "";
  const folder = () => settings().folder;
  const filenamePattern =
    /^pan-(manual|auto|before-restore)-[0-9T-]+-[a-f0-9-]+\.json$/;
  function file(name) {
    assert(
      typeof name === "string" && filenamePattern.test(name),
      "Nombre de respaldo inválido.",
    );
    return path.join(folder(), name);
  }
  function list() {
    if (!fs.existsSync(folder())) return [];
    return fs
      .readdirSync(folder())
      .filter((n) => filenamePattern.test(n))
      .map((name) => {
        const stat = fs.statSync(file(name));
        return {
          name,
          createdAt: stat.mtime.toISOString(),
          bytes: stat.size,
          reason: name.startsWith("pan-auto-")
            ? "automatic"
            : name.startsWith("pan-before-restore-")
              ? "safety"
              : "manual",
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  function write(reason) {
    const payload = { createdAt: new Date().toISOString(), records: rows() };
    const snapshot = {
      format: "pan-backup",
      version: 3,
      payload,
      checksum: digest(payload),
    };
    readBackup(snapshot);
    const name = `pan-${reason}-${payload.createdAt.replace(/[:.Z]/g, "-")}-${randomUUID()}.json`,
      target = file(name),
      temp = target + ".tmp";
    fs.mkdirSync(folder(), { recursive: true });
    let fd;
    try {
      fd = fs.openSync(temp, "wx", 0o600);
      fs.writeFileSync(fd, JSON.stringify(snapshot));
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = undefined;
      fs.renameSync(temp, target);
    } catch (e) {
      if (fd !== undefined) fs.closeSync(fd);
      try {
        fs.unlinkSync(temp);
      } catch {}
      throw e;
    }
    let mirrorError = "";
    const mirror = settings().mirrorFolder;
    if (mirror) {
      if (mirrorBusy) {
        mirrorMissed = true;
        mirrorError =
          "Hay otra segunda copia en curso. Esta copia quedó guardada solo en la carpeta principal.";
        put("backupSettings", { ...settings(), lastMirrorError: mirrorError });
      } else {
        mirrorBusy = true;
        mirrorMissed = false;
        put("backupSettings", {
          ...settings(),
          lastMirrorPending: true,
          lastMirrorError: "",
        });
        cancelMirror = mirrorCopy(
          mirror,
          name,
          JSON.stringify(snapshot),
          (error) => {
            mirrorBusy = false;
            cancelMirror = undefined;
            if (settings().mirrorFolder !== mirror) return;
            put("backupSettings", {
              ...settings(),
              lastMirrorPending: false,
              lastMirrorError:
                error ||
                (mirrorMissed
                  ? "Una copia posterior quedó solo en la carpeta principal. Creá una nueva copia para duplicarla."
                  : ""),
              lastMirrorAt: error
                ? settings().lastMirrorAt
                : new Date().toISOString(),
            });
          },
        );
      }
    }
    return { name, mirrorError, ...backupSummary(payload) };
  }
  function auto(now = Date.now()) {
    const config = settings();
    if (!config.enabled || isClient() || isEmitting()) return;
    if (
      config.lastAutomatic &&
      now - Date.parse(config.lastAutomatic) < config.intervalHours * 3600000
    )
      return;
    try {
      write("auto");
      put("backupSettings", {
        ...settings(),
        lastAutomatic: new Date(now).toISOString(),
        lastError: "",
      });
      const automatic = list().filter((b) => b.reason === "automatic");
      for (const item of automatic.slice(config.retain))
        fs.unlinkSync(file(item.name));
    } catch (e) {
      put("backupSettings", {
        ...settings(),
        lastError: "No se pudo guardar la copia automática: " + e.message,
      });
    }
  }
  function canRestore(payload) {
    assert(!isEmitting(), "Esperá a que termine la operación en curso.");
    assert(
      !all("shift").some((s) => !s.closedAt),
      "Cerrá las cajas abiertas antes de restaurar.",
    );
    assert(
      !all("sale").some((s) => s.status === "pending"),
      "Resolvé los comprobantes pendientes antes de restaurar.",
    );
    const sales = new Map(
      payload.records
        .filter((r) => r.kind === "sale")
        .map((r) => [r.id, r.body]),
    );
    for (const s of all("sale"))
      if (
        s.environment === "production" &&
        ["authorized", "pending"].includes(s.status)
      )
        assert(
          sales.has(s.id) && digest(sales.get(s.id)) === digest(s),
          "Esta copia perdería o modificaría comprobantes fiscales registrados. Usá una copia más reciente.",
        );
  }
  app.use("/api/backups", (req, res, next) => {
    if (req.panRemote || isClient()) {
      if (req.method === "GET" && req.path === "/")
        return res.json({
          managed: false,
          message: "Administrá los respaldos desde Dulce Ana en la PC servidor.",
        });
      return res.status(403).json({
        error:
          "Los respaldos y la restauración se administran únicamente en la PC servidor.",
      });
    }
    next();
  });
  app.get("/api/backups", (req, res) => {
    let copies = [],
      error = "";
    try {
      copies = list();
    } catch (e) {
      error = e.message;
    }
    res.json({
      managed: true,
      settings: settings(),
      copies: copies.slice(0, 200),
      error,
      lastRestore: get("restoreInfo", "main"),
      verification: get("backupVerification", "main"),
    });
  });
  app.post("/api/backups/settings", (req, res) => {
    const b = req.body;
    assert([1, 6, 24].includes(b.intervalHours), "Frecuencia inválida.");
    assert(
      Number.isInteger(b.retain) && b.retain >= 7 && b.retain <= 90,
      "Conservá entre 7 y 90 copias automáticas.",
    );
    assert(
      typeof b.folder === "string" &&
        path.isAbsolute(b.folder) &&
        b.folder.length < 1000,
      "Ingresá una carpeta con ruta absoluta.",
    );
    const target = path.resolve(b.folder);
    fs.mkdirSync(target, { recursive: true });
    const probe = path.join(target, `.pan-write-${randomUUID()}.tmp`);
    fs.writeFileSync(probe, "", { flag: "wx" });
    fs.unlinkSync(probe);
    const mirrorFolder =
      typeof b.mirrorFolder === "string"
        ? b.mirrorFolder.trim()
        : settings().mirrorFolder;
    if (mirrorFolder) {
      assert(
        path.isAbsolute(mirrorFolder) && mirrorFolder.length < 1000,
        "Ingresá una ruta absoluta para la segunda copia.",
      );
      assert(
        path.resolve(mirrorFolder).toLowerCase() !== target.toLowerCase(),
        "La segunda copia debe usar otra carpeta.",
      );
    }
    const next = {
      ...settings(),
      mirrorFolder: mirrorFolder ? path.resolve(mirrorFolder) : "",
      lastMirrorPending: false,
      enabled: b.enabled === true,
      folder: target,
      intervalHours: b.intervalHours,
      retain: b.retain,
      lastError: "",
    };
    if (target !== folder()) next.lastManual = next.lastAutomatic = null;
    put("backupSettings", next);
    res.json(next);
  });
  app.post("/api/backups/create", (req, res) => {
    assert(!isEmitting(), "Esperá a que termine la operación en curso.");
    const result = write("manual");
    put("backupSettings", { ...settings(), lastManual: new Date().toISOString() });
    res.json(result);
  });
  app.get("/api/backups/download/:name", (req, res) => {
    const input = JSON.parse(fs.readFileSync(file(req.params.name), "utf8"));
    readBackup(input);
    res.json(input);
  });
  app.post("/api/backups/verify", (req, res) => {
    assert(!isEmitting(), "Esperá a que termine la operación en curso.");
    const name = req.body.name;
    try {
      const result = verifyRecovery(
        JSON.parse(fs.readFileSync(file(name), "utf8")),
      );
      put("backupVerification", { id: "main", name, ...result });
      res.json({ name, ...result });
    } catch (e) {
      put("backupVerification", {
        id: "main",
        name,
        ok: false,
        verifiedAt: new Date().toISOString(),
        error: e.message,
      });
      throw e;
    }
  });
  app.post("/api/backups/preview", (req, res) => {
    const source = req.body.name
      ? JSON.parse(fs.readFileSync(file(req.body.name), "utf8"))
      : req.body.backup;
    const payload = readBackup(source);
    canRestore(payload);
    const token = randomUUID();
    for (const [id, p] of previews)
      if (p.expires < Date.now()) previews.delete(id);
    if (previews.size >= 3) previews.delete(previews.keys().next().value);
    previews.set(token, {
      payload,
      hash: digest(rows()),
      expires: Date.now() + 15 * 60000,
    });
    res.json({
      token,
      ...backupSummary(payload),
      current: backupSummary({
        createdAt: new Date().toISOString(),
        records: rows(),
      }),
    });
  });
  app.post("/api/backups/restore", (req, res) => {
    assert(
      req.body.confirm === "RESTAURAR",
      "Escribí RESTAURAR para confirmar.",
    );
    const p = previews.get(req.body.token);
    assert(
      p && p.expires > Date.now(),
      "La revisión venció. Volvé a revisar el respaldo.",
    );
    canRestore(p.payload);
    assert(
      digest(rows()) === p.hash,
      "Los datos cambiaron desde la revisión. Volvé a revisar la copia antes de restaurar.",
    );
    const safety = write("before-restore");
    const nextEpoch = randomUUID();
    transaction(() => {
      const remove = db.prepare("DELETE FROM records WHERE kind=?");
      for (const kind of backupKinds) remove.run(kind);
      for (const row of p.payload.records) put(row.kind, row.body);
      put("verification", { id: "main", verifiedAt: null });
      put("dataEpoch", { id: "main", value: nextEpoch });
      put("restoreInfo", {
        id: "main",
        at: new Date().toISOString(),
        safety: safety.name,
      });
    });
    previews.clear();
    resetAuthentication();
    res.json({ ok: true, safety: safety.name, epoch: nextEpoch });
  });
  return {
    epoch,
    start: () => {
      auto();
      timer = setInterval(auto, 60000);
      timer.unref();
    },
    close: () => {
      clearInterval(timer);
      if (cancelMirror) {
        cancelMirror();
        put("backupSettings", {
          ...settings(),
          lastMirrorPending: false,
          lastMirrorError:
            "El servicio se cerró antes de confirmar la segunda copia. Creá una nueva copia al abrir Dulce Ana.",
        });
      }
    },
    auto,
  };
}

