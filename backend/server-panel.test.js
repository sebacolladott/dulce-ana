import test from "node:test";
import assert from "node:assert/strict";
import { terminalTracker } from "./server-panel.js";
test("Actividad por terminal, sin credenciales, con vencimiento y cajas sin conexión", () => {
  let now = 0;
  const tracker = terminalTracker(() => now);
  const req = {
    panTerminal: "terminal-local",
    headers: { "x-pan-version": "0.24.0", authorization: "secret" },
    user: { name: "Ana", role: "cashier", pin: "secret" },
  };
  tracker.observe(req);
  tracker.observe({ ...req, panTerminal: "legacy" });
  tracker.observe({
    ...req,
    panTerminal: "terminal-remote",
    panRemote: true,
    socket: { remoteAddress: "192.168.1.9" },
    headers: { "x-pan-version": "invalid" },
  });
  const rows = () => tracker.snapshot(req.panTerminal, []);
  assert.equal(rows().length, 2);
  assert.equal(rows()[0].version, "0.24.0");
  assert.equal(rows()[1].version, null);
  assert.equal(rows()[1].address, "192.168.1.9");
  assert.ok(!JSON.stringify(rows()).includes("secret"));
  now = 15000;
  assert.equal(rows()[0].active, true);
  now++;
  assert.equal(rows()[0].active, false);
  tracker.observe(req);
  assert.equal(rows().length, 2);
  assert.equal(rows()[0].active, true);
  tracker.forget(req.panTerminal);
  assert.equal(rows().length, 1);
  now = 1800001;
  assert.equal(rows().length, 0);
  const [idle] = tracker.snapshot("", [
    {
      terminalId: req.panTerminal,
      terminalName: "Mostrador",
      openedAt: "2026-09-10T10:00:00Z",
    },
  ]);
  assert.equal(idle.active, false);
  assert.equal(idle.name, "Mostrador");
  assert.equal(idle.seenAt, null);
});
