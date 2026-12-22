export const units = {
  unit: { label: "Unidad", symbol: "u.", step: 1 },
  kg: { label: "Kilogramo", symbol: "kg", step: 0.001 },
  g: { label: "Gramo", symbol: "g", step: 0.001 },
  lb: { label: "Libra", symbol: "lb", step: 0.001 },
  l: { label: "Litro", symbol: "L", step: 0.001 },
  ml: { label: "Mililitro", symbol: "mL", step: 0.001 },
  m: { label: "Metro", symbol: "m", step: 0.001 },
  dozen: { label: "Docena", symbol: "doc.", step: 0.001 },
  halfDozen: { label: "Media docena", symbol: "½ doc.", step: 1 },
  portion: { label: "Porción", symbol: "porc.", step: 1 },
  serving: { label: "Ración", symbol: "rac.", step: 1 },
  slice: { label: "Rebanada", symbol: "reb.", step: 1 },
  pack: { label: "Paquete", symbol: "paq.", step: 1 },
  bag: { label: "Bolsa", symbol: "bolsa", step: 1 },
  box: { label: "Caja", symbol: "caja", step: 1 },
  tray: { label: "Bandeja", symbol: "band.", step: 1 },
  bottle: { label: "Botella", symbol: "bot.", step: 1 },
  can: { label: "Lata", symbol: "lata", step: 1 },
  jar: { label: "Frasco", symbol: "frasco", step: 1 },
  cup: { label: "Vaso", symbol: "vaso", step: 1 },
  sachet: { label: "Sobre", symbol: "sobre", step: 1 },
  bundle: { label: "Atado", symbol: "atado", step: 1 },
};

export const unitInfo = (unit) =>
  Object.hasOwn(units, unit) ? units[unit] : units.unit;
export const quantityUnits = (qty) => Math.round(qty * 1000);
export const roundQuantity = (qty) => quantityUnits(qty) / 1000;
export const validQuantity = (qty, unit) =>
  Number.isFinite(qty) &&
  Number.isSafeInteger(quantityUnits(qty)) &&
  (unitInfo(unit).step === 1
    ? Number.isInteger(qty)
    : roundQuantity(qty) === qty);

export function lineAmount(price, qty, discount = 0) {
  if (Number.isInteger(qty))
    return Math.round((price * qty * (100 - discount)) / 100);
  const numerator =
    BigInt(price) * BigInt(quantityUnits(qty)) * BigInt(100 - discount);
  return Number((numerator + 50000n) / 100000n);
}

export const tracksStock = (product, config) =>
  config?.controlStock !== false && product.stockTracked !== false;

const quantityFormat = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 3,
});
export const formatQuantity = (qty, unit) =>
  quantityFormat.format(qty) + " " + unitInfo(unit).symbol;

export const findProductCode = (products, code) => {
  const value = code.trim();
  return (
    value &&
    products.find(
      (product) => product.sku === value || product.barcode === value,
    )
  );
};
