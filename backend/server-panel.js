import { statSync } from "node:fs";
import { join } from "node:path";
import meta from "./package.json" with { type: "json" };
import { shiftTerminal, validTerminal } from "./terminals.js";

const activeMs = 15_000,
  recentMs = 30 * 60_000;
export function terminalTracker(clock = Date.now) {
  const entries = new Map();
  function observe(req) {
    const id = req.panTerminal;
    if (!validTerminal(id)) return;
    const version = req.headers["x-pan-version"];
    entries.delete(id);
    entries.set(id, {
      id,
      remote: !!req.panRemote,
      address: req.panRemote ? req.socket.remoteAddress : null,
      user: req.user?.name ?? null,
      role: req.user?.role ?? null,
      version:
        typeof version === "string" &&
        /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)
          ? version
          : null,
      seen: clock(),
    });
    if (entries.size > 512) entries.delete(entries.keys().next().value);
  }
  function snapshot(current, shifts) {
    const now = clock();
    const open = new Map(),
      names = new Map();
    for (const shift of shifts) {
      const id = shiftTerminal(shift);
      if (shift.terminalName && !names.has(id))
        names.set(id, shift.terminalName);
      if (!shift.closedAt) open.set(id, shift);
    }
    for (const [id, row] of entries)
      if (now - row.seen > recentMs) entries.delete(id);
    return Array.from(new Set([...entries.keys(), ...open.keys()]), (id) => {
      const entry = entries.get(id);
      const age = entry ? Math.max(0, now - entry.seen) : null;
      const shift = open.get(id);
      return {
        id,
        current: id === current,
        name:
          shift?.terminalName || names.get(id) || "Terminal " + id.slice(0, 8),
        openedAt: shift?.openedAt ?? null,
        active: age !== null && age <= activeMs,
        seenAt: entry ? new Date(entry.seen).toISOString() : null,
        remote: entry?.remote ?? null,
        address: entry?.address ?? null,
        user: entry?.user ?? null,
        role: entry?.role ?? null,
        version: entry?.version ?? null,
      };
    }).sort(
      (a, b) =>
        Number(b.current) - Number(a.current) ||
        Number(b.active) - Number(a.active) ||
        (b.seenAt ?? "").localeCompare(a.seenAt ?? ""),
    );
  }
  return { observe, snapshot, forget: (id) => entries.delete(id) };
}

export function registerServerPanel(app, { get, all, directory, network }) {
  const tracker = terminalTracker();
  app.get("/api/state", (req, res, next) => {
    res.once("finish", () => {
      if (res.statusCode < 400) tracker.observe(req);
    });
    next();
  });
  app.post("/api/auth/logout", (req, res, next) => {
    res.once("finish", () => {
      if (res.statusCode < 400) tracker.forget(req.panTerminal);
    });
    next();
  });
  app.get("/api/server-status", (req, res) => {
    const continuity = get("continuity", "main");
    const backup = get("backupSettings", "main") ?? {};
    const lan = network.state(false);
    const size = (name) =>
      statSync(join(directory, name), { throwIfNoEntry: false })?.size ?? 0;
    const dbBytes = size("pan.sqlite"),
      walBytes = size("pan.sqlite-wal");
    const shifts = all("shift");
    tracker.observe(req);
    const terminals = tracker.snapshot(req.panTerminal, shifts);
    res.set("Cache-Control", "no-store").json({
      version: meta.version,
      at: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
      dbBytes,
      walBytes,
      lan: { enabled: lan.enabled, port: lan.port, failed: !!lan.error },
      integrityCheckedAt: continuity?.integrityCheckedAt ?? null,
      interrupted:
        !!continuity?.lastInterruption &&
        (!continuity.acknowledgedAt ||
          continuity.lastInterruption > continuity.acknowledgedAt),
      backup: {
        enabled: backup.enabled !== false,
        lastAutomatic: backup.lastAutomatic ?? null,
        lastManual: backup.lastManual ?? null,
        failed: !!backup.lastError,
        mirrorFailed: !!backup.lastMirrorError,
        mirrorPending: !!backup.lastMirrorPending,
      },
      activeSeconds: activeMs / 1000,
      recentMinutes: recentMs / 60000,
      terminals,
    });
  });
}
