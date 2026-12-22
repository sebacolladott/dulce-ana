import { DatabaseSync } from "node:sqlite";
import { readBackup, digest, backupSummary } from "./backup-format.js";
export function verifyRecovery(input) {
  const started = Date.now(),
    payload = readBackup(input),
    db = new DatabaseSync(":memory:");
  try {
    db.exec(
      "CREATE TABLE records(kind TEXT NOT NULL,id TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(kind,id)); BEGIN IMMEDIATE;",
    );
    const insert = db.prepare("INSERT INTO records VALUES (?,?,?)");
    for (const r of payload.records)
      insert.run(r.kind, r.id, JSON.stringify(r.body));
    db.exec("COMMIT;");
    const restored = db
      .prepare("SELECT kind,id,body FROM records ORDER BY rowid")
      .all()
      .map((r) => ({ ...r, body: JSON.parse(r.body) }));
    if (digest(restored) !== digest(payload.records))
      throw Error("La restauración de prueba no coincide con el respaldo.");
    const integrity = db.prepare("PRAGMA quick_check").get();
    if (Object.values(integrity)[0] !== "ok")
      throw Error("La base de prueba no superó la verificación de integridad.");
    return {
      ok: true,
      verifiedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      records: restored.length,
      ...backupSummary(payload),
    };
  } finally {
    db.close();
  }
}
export function createContinuity({ db, get, all, put, transaction }) {
  const integrity = db.prepare("PRAGMA quick_check").all();
  if (integrity.length !== 1 || Object.values(integrity[0])[0] !== "ok")
    throw Error(
      "La base no superó la verificación de integridad. Conservá la carpeta de datos y recuperá una copia; Dulce Ana no la reemplazó.",
    );
  const previous = get("continuity", "main");
  const startedAt = new Date().toISOString();
  transaction(() => {
    for (const job of all("printJob").filter((j) => j.status === "sending"))
      put("printJob", {
        ...job,
        status: "uncertain",
        interruptedAt: startedAt,
      });
    put("continuity", {
      id: "main",
      startedAt,
      cleanShutdown: false,
      lastInterruption:
        previous && !previous.cleanShutdown
          ? startedAt
          : previous?.lastInterruption || null,
      acknowledgedAt: previous?.acknowledgedAt || null,
      integrityCheckedAt: startedAt,
    });
  });
  const status = () => {
    const run = get("continuity", "main");
    return {
      ...run,
      integrity: "ok",
      pendingSales: all("sale")
        .filter((s) => s.status === "pending")
        .map((s) => ({
          id: s.id,
          createdAt: s.createdAt,
          environment: s.environment,
        })),
      uncertainPrints: all("printJob")
        .filter((j) => ["sending", "uncertain"].includes(j.status))
        .slice(0, 50)
        .map((j) => ({
          id: j.id,
          station: j.station,
          printer: j.printer,
          createdAt: j.createdAt,
          status: j.status,
        })),
      openShifts: all("shift").filter((s) => !s.closedAt).length,
    };
  };
  return {
    status,
    acknowledge: () => {
      put("continuity", {
        ...get("continuity", "main"),
        acknowledgedAt: new Date().toISOString(),
      });
      return status();
    },
    close: () =>
      put("continuity", {
        ...get("continuity", "main"),
        cleanShutdown: true,
        closedAt: new Date().toISOString(),
      }),
  };
}
