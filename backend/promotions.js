import { lineAmount } from "./catalog.js";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Argentina/Buenos_Aires",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function pricePromotions(
  lines,
  rules = [],
  discount = 0,
  now = new Date(),
) {
  const amounts = new Map(
    lines.map((line) => [line.id, lineAmount(line.price, line.qty, discount)]),
  );
  const applied = [];
  if (discount) return { amounts, applied, savings: 0 };
  const available = new Map(
    lines
      .filter(
        (line) =>
          !line.manual && line.scalePrice === undefined && line.price > 0,
      )
      .map((line) => [line.id, line]),
  );
  const used = new Set();
  const time = clock.format(now);
  for (const rule of rules) {
    if (rule.enabled === false) continue;
    if (
      rule.start &&
      !(rule.start < rule.end
        ? time >= rule.start && time < rule.end
        : time >= rule.start || time < rule.end)
    )
      continue;
    const components = rule.items.map((item) => ({
      ...item,
      line: available.get(item.id),
    }));
    if (components.some((item) => !item.line || used.has(item.id))) continue;
    const count = Math.min(
      ...components.map((item) =>
        Math.floor((item.line.qty + 1e-8) / item.qty),
      ),
    );
    if (count < 1) continue;
    const bases = components.map((item) =>
      lineAmount(item.line.price, count * item.qty),
    );
    const base = bases.reduce((sum, value) => sum + value, 0);
    const requested = rule.percent
      ? Math.round((base * rule.percent) / 100)
      : base - count * rule.price;
    let remaining = Math.min(
      requested,
      components.reduce(
        (sum, item, index) =>
          sum + Math.max(0, Math.min(bases[index], amounts.get(item.id) - 1)),
        0,
      ),
    );
    if (remaining <= 0) continue;
    const savings = remaining;
    let capacity = components.reduce(
      (sum, item, index) =>
        sum + Math.max(0, Math.min(bases[index], amounts.get(item.id) - 1)),
      0,
    );
    components.forEach((item, index) => {
      const current = amounts.get(item.id);
      const limit = Math.max(0, Math.min(bases[index], current - 1));
      const share = capacity ? Math.round((remaining * limit) / capacity) : 0;
      amounts.set(item.id, current - share);
      remaining -= share;
      capacity -= limit;
      used.add(item.id);
    });
    applied.push({ id: rule.id, name: rule.name, savings, count });
  }
  return {
    amounts,
    applied,
    savings: applied.reduce((sum, item) => sum + item.savings, 0),
  };
}
