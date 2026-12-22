import test from "node:test";
import assert from "node:assert/strict";
import { suggestedPrice } from "./lib/prices.js";
test("Precios en centavos, descuentos y margen sobre venta", () => {
  const p = { price: 10000, unitCost: 6000 };
  assert.equal(suggestedPrice(p, "percent", "-12,5", 1), 8750);
  assert.equal(suggestedPrice(p, "percent", "11", 1000), 12000);
  assert.equal(suggestedPrice(p, "margin", "40", 1), 10000);
  assert.equal(suggestedPrice(p, "margin", "30", 1), 8572);
  assert.equal(suggestedPrice(p, "margin", "100", 1), null);
  assert.equal(suggestedPrice({}, "margin", "35", 1), null);
  assert.equal(suggestedPrice(p, "percent", "-100", 1), null);
});
