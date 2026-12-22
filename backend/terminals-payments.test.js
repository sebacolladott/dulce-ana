import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { refundPayments } from "./payments.js";

test("dos terminales aíslan sus cajas y una venta mixta conserva arqueo, devoluciones y respaldo", async () => {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), "pan-terminals-test-"),
  );
  const entry = process.env.PAN_TEST_BUNDLE
    ? path.join(process.env.PAN_BUILD_DIR || "runtime", "server.cjs")
    : "index.js";
  const server = spawn(process.execPath, [entry], {
    env: {
      ...process.env,
      PAN_DATA_DIR: directory,
      PAN_PORT: "0",
      PAN_MANAGED_BACKEND: "1",
    },
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exited = once(server, "close");
  try {
    const [output] = await Promise.race([once(server.stdout, "data"), exited]);
    const base = String(output).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    assert.ok(base);
    const client =
      (terminal) =>
      async (url, body, expected = 200) => {
        const response = await fetch(base + "/api" + url, {
          method: body === undefined ? "GET" : "POST",
          headers: {
            "X-Pan-Client": "desktop",
            "Content-Type": "application/json",
            ...(terminal ? { "X-Pan-Terminal": terminal } : {}),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const value = await response.json();
        assert.equal(response.status, expected, JSON.stringify(value));
        return value;
      };
    const legacy = client();
    const a = client("terminal-a-001");
    const b = client("terminal-b-002");
    const product = await a("/products", {
      name: "Pan",
      sku: "P",
      price: 1500,
      stock: 10,
      vat: 21,
    });
    const prior = await legacy("/shifts/open", { opening: 1000 });
    const priorSale = await legacy("/sales", {
      id: "venta-anterior",
      items: [{ id: product.id, qty: 1 }],
      payment: "Efectivo",
      mode: "internal",
      type: 11,
    });
    await a("/shifts/close", { counted: 2500 }, 400);
    const [first, second] = await Promise.all([
      a("/shifts/claim", { id: prior.id, terminalName: "Mostrador" }),
      b("/shifts/open", { opening: 3000, terminalName: "Barra" }),
    ]);
    assert.equal(first.id, priorSale.shiftId);
    assert.notEqual(first.id, second.id);
    assert.equal((await a("/state")).terminalId, first.terminalId);
    assert.equal((await b("/state")).terminalId, second.terminalId);
    await b("/shifts/claim", { id: prior.id }, 400);
    await a("/shifts/open", { opening: 0 }, 400);
    const sale = {
      id: "venta-mixta-001",
      items: [{ id: product.id, qty: 2 }],
      payment: "Mixto",
      mode: "internal",
      type: 11,
      payments: [
        { method: "Efectivo", amount: 1200 },
        { method: "Transferencia", amount: 1800 },
      ],
      received: 2000,
    };
    await a("/sales", { ...sale, shiftId: second.id }, 400);
    await a("/sales", { ...sale, received: 1000 }, 400);
    await a(
      "/sales",
      {
        ...sale,
        payments: [
          { method: "Efectivo", amount: 1200 },
          { method: "Efectivo", amount: 1800 },
        ],
      },
      400,
    );
    await a(
      "/sales",
      {
        ...sale,
        payments: [
          { method: "Efectivo", amount: 1200 },
          { method: "Transferencia", amount: 1799 },
        ],
      },
      400,
    );
    const mixed = await a("/sales", sale);
    assert.equal(mixed.shiftId, first.id);
    assert.equal(mixed.total, 3000);
    assert.equal(mixed.change, 800);
    assert.deepEqual(mixed.payments, sale.payments);
    assert.equal((await a("/sales", sale)).id, mixed.id);
    await b("/sales", sale, 400);
    await b("/sales/" + mixed.id + "/cancel", {}, 400);
    const refund = await b("/sales/" + mixed.id + "/refund", {
      items: [{ id: product.id, qty: 1 }],
    });
    assert.equal(refund.shiftId, second.id);
    assert.deepEqual(refund.payments, [
      { method: "Efectivo", amount: -600 },
      { method: "Transferencia", amount: -900 },
    ]);
    const openBackup = await a("/backups/create", {});
    assert.ok((await a("/backups/download/" + openBackup.name)).payload);
    await a("/shifts/close", { counted: 3700, shiftId: second.id }, 400);
    assert.equal(
      (await a("/shifts/close", { counted: 3700, shiftId: first.id })).expected,
      3700,
    );
    assert.equal((await b("/shifts/close", { counted: 2400 })).expected, 2400);
    const report = await a("/cash-report?date=" + mixed.date);
    assert.equal(report.sales, 4500);
    assert.equal(report.refunds, 1500);
    assert.deepEqual(report.shifts.map(shift => shift.name).sort(), ["Barra", "Mostrador"]);
    assert.equal(report.shifts.find(shift => shift.id === second.id).entries[0].id, refund.id);

    assert.equal((await a("/state")).products[0].stock, 8);
    const { name } = await a("/backups/create", {});
    const { token } = await a("/backups/preview", { name });
    await a("/backups/restore", { token, confirm: "RESTAURAR" });
    assert.deepEqual(
      (await b("/state")).sales.find((record) => record.id === mixed.id)
        .payments,
      sale.payments,
    );
  } finally {
    server.stdin.end();
    await exited;
    await rm(directory, { recursive: true, force: true });
  }
});

test("los reintegros parciales consecutivos conservan los centavos por medio de pago", () => {
  const original = {
    payment: "Mixto",
    total: 1001,
    payments: [
      { method: "Efectivo", amount: 1 },
      { method: "Transferencia", amount: 1000 },
    ],
  };
  const first = { ...refundPayments(original, 499), total: -499 };
  assert.equal(first.payment, "Transferencia");
  assert.deepEqual(refundPayments(original, 502, [first]), {
    payment: "Mixto",
    payments: [
      { method: "Efectivo", amount: -1 },
      { method: "Transferencia", amount: -501 },
    ],
  });
});
