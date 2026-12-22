import { assert, text } from "./domain.js";
export const sectors = { bar: "Barra", kitchen: "Cocina" };
export function printingSettings(body, printers) {
  const valid = (name) =>
    !name || printers.some((p) => p.name === name && !p.virtual);
  const printer = text(body.printer, 250);
  assert(
    valid(printer),
    "Elegí una impresora física instalada para los comprobantes.",
  );
  const stations = {};
  for (const [key, label] of Object.entries(sectors)) {
    const value = body.stations?.[key] || {};
    stations[key] = {
      printer: text(value.printer, 250),
      width: Number(value.width || 80),
    };
    assert(
      valid(stations[key].printer),
      `Elegí una impresora física instalada para ${label}.`,
    );
    assert(
      [58, 80].includes(stations[key].width),
      `Ancho de papel inválido para ${label}.`,
    );
  }
  assert(
    !body.autoPrint || printer,
    "Seleccioná una impresora antes de activar la impresión automática de comprobantes.",
  );
  assert(
    !body.autoComandas || Object.values(stations).every((s) => s.printer),
    "Configurá barra y cocina antes de activar las comandas automáticas.",
  );
  return {
    id: "main",
    printer,
    autoPrint: body.autoPrint === true,
    stations,
    autoComandas: body.autoComandas === true,
  };
}
export function printDestination(body, preferences, get) {
  if (body.station !== undefined) {
    assert(
      Object.hasOwn(sectors, body.station),
      "Sector de impresión inválido.",
    );
    const destination = preferences?.stations?.[body.station];
    assert(
      destination?.printer,
      `Configurá la impresora de ${sectors[body.station]} antes de imprimir la comanda.`,
    );
    const order = get("cafeOrder", body.orderId);
    assert(order, "Pedido inexistente.");
    assert(
      Array.isArray(body.lineIds) &&
        body.lineIds.length > 0 &&
        new Set(body.lineIds).size === body.lineIds.length,
      "Seleccioná líneas de la comanda.",
    );
    assert(
      body.lineIds.every((id) =>
        order.lines.some(
          (l) =>
            l.id === id &&
            l.station === body.station &&
            l.stage !== "draft" &&
            l.stage !== "cancelled",
        ),
      ),
      "La comanda contiene líneas sin enviar, canceladas o de otro sector.",
    );
    return destination;
  }
  assert(
    preferences?.printer,
    "Elegí una impresora preferida en Configuración.",
  );
  return { printer: preferences.printer, width: body.width };
}
