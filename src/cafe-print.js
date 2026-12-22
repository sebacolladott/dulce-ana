export const stationNames = { bar: "Barra", kitchen: "Cocina" };
export function sectorDocuments(
  order,
  label,
  { station, lineIds, automatic = false } = {},
) {
  return Object.keys(stationNames)
    .filter((s) => !station || s === station)
    .flatMap((s) => {
      const lines = order.lines.filter(
        (l) =>
          l.station === s &&
          l.stage !== "draft" &&
          l.stage !== "cancelled" &&
          (!lineIds || lineIds.includes(l.id)),
      );
      return lines.length
        ? [
            {
              kind: "kitchen",
              station: s,
              label,
              automatic,
              order: { ...order, lines },
            },
          ]
        : [];
    });
}
