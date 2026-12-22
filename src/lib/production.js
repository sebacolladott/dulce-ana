import {
  quantityUnits,
  roundQuantity,
  unitInfo,
  lineAmount,
} from "../../backend/catalog.js";
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
});
export const offsetDate = (iso, n) =>
  new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
export function planProduction({
  today,
  target,
  weeks,
  sales,
  recipes,
  products,
}) {
  const catalog = new Map(products.map((p) => [p.id, p]));
  const samples = new Set(
    Array.from({ length: weeks }, (_, i) => offsetDate(target, -7 * (i + 1))),
  );
  const active = new Set(),
    past = new Map(),
    sold = new Map();
  for (const sale of sales) {
    const historical = samples.has(sale.date);
    if (
      (!historical && sale.date !== target) ||
      sale.environment === "homologation" ||
      sale.kind === "debit" ||
      !["internal", "authorized", "refunded"].includes(sale.status)
    )
      continue;
    if (historical && sale.total > 0) active.add(sale.date);
  }
  for (const sale of sales) {
    const historical = active.has(sale.date);
    if (
      (!historical && !(target === today && sale.date === today)) ||
      sale.environment === "homologation" ||
      sale.kind === "debit" ||
      !["internal", "authorized", "refunded"].includes(sale.status)
    )
      continue;
    const totals = historical ? past : sold;
    for (const line of sale.lines ?? []) {
      if (line.manual) continue;
      const id = line.stockProductId || line.id;
      totals.set(
        id,
        (totals.get(id) ?? 0) +
          Math.sign(sale.total) * quantityUnits(line.creditQty ?? line.qty),
      );
    }
  }
  const needs = new Map();
  const rows = [];
  for (const recipe of recipes) {
    const p = catalog.get(recipe.productId);
    if (!p) continue;
    const step = quantityUnits(unitInfo(p.unit).step);
    const forecast = active.size
      ? Math.ceil(Math.max(0, past.get(p.id) ?? 0) / (active.size * step)) *
        step
      : 0;
    const done = Math.max(0, sold.get(p.id) ?? 0);
    const batches = Math.ceil(
      Math.max(0, forecast - done - quantityUnits(p.stock)) /
        quantityUnits(recipe.qty),
    );
    const output = roundQuantity(batches * recipe.qty);
    rows.push({
      product: p,
      forecast: forecast / 1000,
      sold: done / 1000,
      batches,
      output,
    });
    if (batches)
      for (const line of recipe.ingredients)
        needs.set(
          line.productId,
          (needs.get(line.productId) ?? 0) + quantityUnits(line.qty) * batches,
        );
  }
  const ingredients = Array.from(needs, ([id, amount]) => {
    const p = catalog.get(id);
    return {
      id,
      product: p,
      amount: amount / 1000,
      missing: Math.max(0, amount - quantityUnits(p?.stock ?? 0)) / 1000,
    };
  });
  return {
    days: active.size,
    rows: rows.sort((a, b) => b.batches - a.batches),
    ingredients,
  };
}

export function wasteReport(moves, products, today, days) {
  const start = offsetDate(today, 1 - days);
  const catalog = new Map(products.map((p) => [p.id, p]));
  const groups = new Map();
  let cost = 0,
    unknown = 0,
    count = 0,
    estimated = 0;
  for (const m of moves) {
    if (m.type !== "merma") continue;
    const date = calendar.format(new Date(m.at));
    if (date < start || date > today) continue;
    const p = catalog.get(m.productId);
    const unit = m.unit ?? p?.unit ?? "unit";
    const key = JSON.stringify([m.productId, unit]);
    const row = groups.get(key) ?? {
      key,
      name: p?.name ?? m.productId,
      unit,
      qty: 0,
      cost: 0,
      unknown: 0,
      reasons: new Map(),
    };
    const qty = Math.abs(m.qty);
    row.qty = roundQuantity(row.qty + qty);
    const reason = m.reason || "Sin motivo";
    row.reasons.set(
      reason,
      roundQuantity((row.reasons.get(reason) ?? 0) + qty),
    );
    count++;
    const price =
      m.unitCost ?? (unit === (p?.unit ?? "unit") ? p?.unitCost : undefined);
    if (Number.isSafeInteger(price)) {
      if (m.unitCost == null) estimated++;
      const amount = lineAmount(price, qty);
      row.cost += amount;
      cost += amount;
    } else {
      unknown++;
      row.unknown++;
    }
    groups.set(key, row);
  }
  return {
    count,
    cost,
    unknown,
    estimated,
    rows: [...groups.values()].sort((a, b) => b.cost - a.cost),
  };
}
