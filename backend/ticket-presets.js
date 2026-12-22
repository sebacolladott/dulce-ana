import { assert, text } from "./domain.js";
import { validateTicket } from "./tickets.js";

export const ticketPresetOperations = [
  "all",
  "counter",
  "table",
  "takeaway",
  "delivery",
];
export function validatePreset(b) {
  assert(
    typeof b.id === "string" && /^[a-zA-Z0-9-]{10,80}$/.test(b.id),
    "Plantilla inválida.",
  );
  const name = text(b.name, 60);
  assert(
    name && ticketPresetOperations.includes(b.operation),
    "Ingresá el nombre y tipo de operación.",
  );
  assert(
    b.terminal === "" ||
      (typeof b.terminal === "string" &&
        /^[a-zA-Z0-9-]{6,80}$/.test(b.terminal)),
    "Terminal inválida.",
  );
  return {
    id: b.id,
    name,
    terminal: b.terminal,
    operation: b.operation,
    design: validateTicket(b.design ?? {}, "internal"),
  };
}
export function chooseTicket(presets, operation, terminal, fallback) {
  const matches = presets.filter(
    (p) =>
      (!p.terminal || p.terminal === terminal) &&
      (p.operation === "all" || p.operation === operation),
  );
  const priority = (p) =>
    Number(p.operation === operation) * 2 + Number(!!p.terminal);
  matches.sort((a, b) => priority(b) - priority(a));
  return matches[0]?.design || fallback;
}
