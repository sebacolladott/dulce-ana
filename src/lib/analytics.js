import { salePayments } from "./payments.js";

const zone = { timeZone: "America/Argentina/Buenos_Aires" };
const localDay = new Intl.DateTimeFormat("en-CA", zone);
const hour = new Intl.DateTimeFormat("es-AR", {
  ...zone,
  hour: "2-digit",
  hourCycle: "h23",
});
const add = (map, key, value) => map.set(key, (map.get(key) ?? 0) + value);
const ranked = (map) => Array.from(map).sort((a, b) => b[1] - a[1]);
const bucket = (date) => ({
  date,
  net: 0,
  gross: 0,
  count: 0,
  refunds: 0,
  debits: 0,
});

export function summarizeSales(sales, end, length) {
  const last = Date.parse(end);
  const dates = Array.from({ length: length * 2 }, (_, i) =>
    bucket(
      new Date(last - (length * 2 - 1 - i) * 86400000)
        .toISOString()
        .slice(0, 10),
    ),
  );
  const byDay = new Map(dates.map((d) => [d.date, d]));
  const days = dates.slice(length);
  const products = new Map(),
    payments = new Map(),
    hours = new Map();
  function record(date, amount, sale) {
    const d = byDay.get(date);
    if (!d) return;
    d.net += amount;
    if (amount < 0) {
      d.refunds -= amount;
      return;
    }
    if (sale?.kind === "debit") {
      d.debits += amount;
      return;
    }
    if (
      !sale ||
      !amount ||
      sale.status === "refunded" ||
      sale.kind === "credit"
    )
      return;
    d.gross += amount;
    d.count++;
    if (date < days[0].date) return;
    const time = Date.parse(sale.createdAt);
    if (Number.isFinite(time)) add(hours, hour.format(time), 1);
    for (const p of salePayments(sale))
      add(payments, p.method || "Sin identificar", p.amount);
    const lines = sale.lines ?? [];
    // Distribute ticket discounts in cents, preserving the exact total.
    let base = lines.reduce((sum, line) => sum + line.total, 0),
      balance = amount;
    for (const line of lines) {
      if (base <= 0) break;
      const share = Math.round((balance * line.total) / base);
      add(products, line.name || "Sin nombre", share);
      balance -= share;
      base -= line.total;
    }
    if (balance) add(products, "Sin detalle", balance);
  }
  for (const s of sales) {
    if (
      s.environment === "homologation" ||
      !["internal", "authorized", "refunded"].includes(s.status)
    )
      continue;
    record(s.date, s.total + (s.mercadoPago?.previouslyReconciled ?? 0), s);
    for (const adjustment of s.mercadoPago?.adjustments ?? []) {
      const when = Date.parse(
        adjustment.at ?? adjustment.createdAt ?? s.createdAt,
      );
      record(
        Number.isFinite(when) ? localDay.format(when) : s.date,
        -adjustment.cents,
      );
    }
  }
  function totals(rows) {
    const result = bucket(rows[0].date);
    for (const d of rows)
      for (const key of ["net", "count", "gross", "refunds", "debits"])
        result[key] += d[key];
    result.average = result.count ? Math.round(result.gross / result.count) : 0;
    return result;
  }
  const previous = dates.slice(0, length);
  return {
    days,
    previous,
    current: totals(days),
    prior: totals(previous),
    products: ranked(products),
    payments: ranked(payments),
    peak: ranked(hours)[0],
  };
}
