import { assert, text } from "./domain.js";
export const validDinerId = (id) =>
  typeof id === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(id);
export function validateDiners(diners, lines) {
  assert(
    Array.isArray(diners) && diners.length > 0 && diners.length <= 100,
    "Indicá entre 1 y 100 comensales.",
  );
  const ids = new Set();
  for (const d of diners) {
    assert(
      validDinerId(d.id) && !ids.has(d.id) && text(d.name, 60),
      "Comensal inválido o repetido.",
    );
    ids.add(d.id);
  }
  for (const l of lines.filter((l) => l.stage !== "cancelled")) {
    const a = l.diners;
    assert(
      a && typeof a === "object" && !Array.isArray(a),
      "Asigná los productos a los comensales.",
    );
    assert(
      Object.entries(a).every(
        ([id, q]) => ids.has(id) && Number.isInteger(q) && q >= 0,
      ),
      "Asignación de comensales inválida.",
    );
    assert(
      Object.values(a).reduce((n, q) => n + q, 0) === l.qty,
      "La suma por comensal debe coincidir con la cantidad de cada producto.",
    );
  }
}
export function dinerBalances(line, diners, sales) {
  return Object.fromEntries(
    (diners || []).map((d) => {
      const used = sales
        .filter((s) => s.cafeDinerId === d.id)
        .flatMap((s) => s.lines)
        .filter((l) => l.cafeLineId === line.id)
        .reduce((n, l) => n + l.qty, 0);
      return [
        d.id,
        line.stage === "cancelled"
          ? 0
          : Math.max(0, (line.diners?.[d.id] || 0) - used),
      ];
    }),
  );
}
export function assignDiners(order, body, sales) {
  const diners = (body.diners || []).map((d) => ({
    id: d.id,
    name: text(d.name, 60),
  }));
  assert(
    Array.isArray(body.allocations) &&
      body.allocations.length ===
        order.lines.filter((l) => l.stage !== "cancelled").length,
    "Asignación incompleta.",
  );
  assert(
    new Set(body.allocations.map((a) => a.lineId)).size ===
      body.allocations.length,
    "Producto repetido.",
  );
  const lines = order.lines.map((l) =>
    l.stage === "cancelled"
      ? l
      : {
          ...l,
          diners: body.allocations.find((a) => a.lineId === l.id)?.quantities,
        },
  );
  validateDiners(diners, lines);
  assert(
    !sales.some((s) => !s.cafeDinerId),
    "No se puede dividir una cuenta con cobros anteriores sin comensal.",
  );
  for (const s of sales) {
    assert(
      diners.some((d) => d.id === s.cafeDinerId),
      "No se puede quitar un comensal con cobros.",
    );
    for (const paid of s.lines) {
      const line = lines.find((l) => l.id === paid.cafeLineId);
      if (!line) continue;
      const used = sales
        .filter((x) => x.cafeDinerId === s.cafeDinerId)
        .flatMap((x) => x.lines)
        .filter((l) => l.cafeLineId === line.id)
        .reduce((n, l) => n + l.qty, 0);
      assert(
        (line.diners?.[s.cafeDinerId] || 0) >= used,
        "No se pueden reasignar consumos ya cobrados.",
      );
    }
  }
  order.diners = diners;
  order.lines = lines;
}
