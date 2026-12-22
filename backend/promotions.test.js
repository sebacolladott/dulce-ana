import test from "node:test";
import assert from "node:assert/strict";
import { pricePromotions } from "./promotions.js";

test("aplica combos por cantidad, respeta el horario argentino y evita superposiciones", () => {
  const lines = [{ id: "coffee", price: 501, qty: 3 }, { id: "toast", price: 299, qty: 2 }];
  const combo = { id: "combo", name: "Desayuno", items: [{ id: "coffee", qty: 1 }, { id: "toast", qty: 1 }], start: "07:00", end: "11:00", price: 650 };
  const bulk = { id: "bulk", name: "Tres cafés", items: [{ id: "coffee", qty: 3 }], percent: 10 };
  const active = pricePromotions(lines, [combo, bulk], 0, new Date("2026-11-25T11:00:00Z"));
  assert.equal(active.applied.length, 1);
  assert.equal(active.applied[0].count, 2);
  assert.equal(active.savings, 300);
  assert.equal([...active.amounts.values()].reduce((a, b) => a + b, 0), 1801);
  assert.equal(pricePromotions(lines, [combo, bulk], 0, new Date("2026-11-25T14:00:00Z")).applied[0].id, "bulk");
  assert.equal(pricePromotions(lines, [combo, bulk], 10).applied.length, 0);
  assert.equal(pricePromotions([{ ...lines[0], scalePrice: 501 }, lines[1]], [combo, bulk]).applied.length, 0);
});
