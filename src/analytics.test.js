import test from "node:test";
import assert from "node:assert/strict";
import { summarizeSales } from "./lib/analytics.js";
const sale = {
  status: "internal",
  total: 901,
  date: "2026-12-15",
  createdAt: "2026-12-16T01:20:00Z",
  payments: [
    { method: "Efectivo", amount: 500 },
    { method: "Débito", amount: 401 },
  ],
  lines: [
    { name: "Pan", total: 500 },
    { name: "Café", total: 500 },
  ],
};
test("Reparte descuentos sin perder centavos y separa pagos mixtos", () => {
  const r = summarizeSales(
    [
      sale,
      { ...sale, status: "pending" },
      { ...sale, environment: "homologation" },
    ],
    sale.date,
    7,
  );
  assert.deepEqual(r.peak, ["22", 1]);
  assert.deepEqual(r.products, [
    ["Pan", 451],
    ["Café", 450],
  ]);
  assert.deepEqual(r.payments, [
    ["Efectivo", 500],
    ["Débito", 401],
  ]);
  assert.equal(r.current.average, 901);
  assert.equal(r.days[0].date, "2026-12-09");
});
test("Reintegro parcial y devolución final se descuentan una sola vez", () => {
  const r = summarizeSales(
    [
      {
        ...sale,
        date: "2026-12-08",
        mercadoPago: {
          adjustments: [{ at: "2026-12-10T01:00:00Z", cents: 300 }],
        },
      },
      {
        ...sale,
        status: "refunded",
        total: -901,
        mercadoPago: { previouslyReconciled: 300 },
      },
    ],
    sale.date,
    7,
  );
  assert.equal(r.prior.net, 901);
  assert.equal(r.days[0].net, -300);
  assert.equal(r.current.net, -901);
  assert.equal(r.current.count, 0);
  assert.equal(r.current.average, 0);
});
test("Las notas modifican el neto sin sumar tickets", () => {
  const r = summarizeSales(
    [
      sale,
      { ...sale, kind: "credit", total: -200 },
      { ...sale, kind: "debit", total: 100 },
    ],
    sale.date,
    30,
  );
  assert.equal(r.current.net, 801);
  assert.equal(r.current.count, 1);
  assert.equal(r.current.refunds, 200);
  assert.equal(r.current.debits, 100);
  assert.equal(r.previous.at(-1).date, "2026-11-15");
});
