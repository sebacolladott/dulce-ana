import test from "node:test";
import assert from "node:assert/strict";
import { planProduction, wasteReport } from "./lib/production.js";
const today = "2026-12-15";
const products = [
  { id: "bread", stock: 2 },
  { id: "pie", stock: 0 },
  { id: "flour", unit: "kg", stock: 1.2, unitCost: 500 },
];
const recipes = ["bread", "pie"].map((productId) => ({
  productId,
  qty: 4,
  ingredients: [{ productId: "flour", qty: 0.5 }],
}));
const sale = (date, qty, id = "bread") => ({
  date,
  status: "internal",
  total: 100,
  lines: [{ id, qty }],
});
const plan = (sales, target = today) =>
  planProduction({ today, target, weeks: 4, products, recipes, sales });
test("Pronóstico por día activo, stock, ventas de hoy y faltantes compartidos", () => {
  const result = plan([
    sale("2026-12-08", 12),
    sale("2026-12-01", 8),
    sale("2026-12-08", 5, "pie"),
    sale(today, 3),
    sale("2026-12-14", 200),
  ]);
  assert.equal(result.days, 2);
  assert.deepEqual(
    result.rows.map((r) => [r.forecast, r.batches, r.output]),
    [
      [10, 2, 8],
      [3, 1, 4],
    ],
  );
  assert.equal(result.ingredients[0].missing, 0.3);
});
test("Excluye pruebas, pendientes, fechas fuera de ventana y notas de débito", () => {
  const s = sale("2026-12-08", 15);
  const r = plan([
    { ...s, status: "pending" },
    { ...s, environment: "homologation" },
    { ...s, kind: "debit" },
    sale("2026-11-10", 100),
  ]);
  assert.equal(r.days, 0);
  assert.equal(r.ingredients.length, 0);
});
test("Para mañana resta créditos por cantidad y no descuenta las ventas de hoy", () => {
  const r = plan(
    [
      sale(today, 20),
      sale("2026-12-09", 10),
      {
        ...sale("2026-12-09", 1),
        total: -10,
        kind: "credit",
        lines: [{ id: "bread", qty: 1, creditQty: 4 }],
      },
    ],
    "2026-12-16",
  );
  assert.equal(r.rows[0].forecast, 6);
  assert.equal(r.rows[0].batches, 1);
});
test("Mermas en hora argentina, costo histórico, estimado y sin datos", () => {
  const m = {
    type: "merma",
    productId: "flour",
    unit: "kg",
    at: "2026-12-16T02:00:00Z",
    qty: -0.5,
    reason: "Humedad",
  };
  const r = wasteReport(
    [
      m,
      { ...m, unitCost: 400 },
      { ...m, productId: "pie", unit: "unit", qty: -1 },
      { ...m, type: "ajuste" },
      { ...m, at: "2026-12-16T03:00:00Z" },
      { ...m, at: "2026-12-08T15:00:00Z" },
    ],
    products,
    today,
    7,
  );
  assert.equal(r.count, 3);
  assert.equal(r.cost, 450);
  assert.equal(r.estimated, 1);
  assert.equal(r.unknown, 1);
  assert.equal(r.rows[0].reasons.get("Humedad"), 1);
});
