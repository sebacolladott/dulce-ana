import {
  findProductCode,
  lineAmount,
  roundQuantity,
  unitInfo,
  validQuantity,
} from "@catalog";
import { barcodePattern } from "@/lib/barcode";

export function scannedProduct(products, rawCode, settings, requestedQuantity) {
  const code = rawCode.trim();
  const exact = findProductCode(products, code);
  if (exact) return { product: exact, quantity: requestedQuantity };
  const prefix = code.slice(0, 2);
  const isWeight =
    Boolean(settings?.weightPrefix) && prefix === settings.weightPrefix;
  const isAmount =
    Boolean(settings?.amountPrefix) && prefix === settings.amountPrefix;
  if (!isWeight && !isAmount)
    throw new Error("No existe un producto con ese código.");
  if (!barcodePattern(code))
    throw new Error("El código de la balanza no es un EAN-13 válido.");
  if (requestedQuantity != null)
    throw new Error("El código de balanza ya incluye la cantidad.");

  const plu = code.slice(2, 7);
  const candidates = products.filter(
    (product) =>
      /^\d{1,5}$/.test(product.sku) && product.sku.padStart(5, "0") === plu,
  );
  if (candidates.length !== 1)
    throw new Error(
      "El PLU de la balanza debe corresponder a un solo producto.",
    );
  const [product] = candidates;
  if (unitInfo(product.unit).step === 1)
    throw new Error("Configurá una unidad fraccionaria para este producto.");

  const encoded = Number(code.slice(7, 12));
  if (isWeight) {
    const quantity = encoded / 10 ** settings.weightDecimals;
    if (quantity > 0 && validQuantity(quantity, product.unit))
      return { product, quantity };
    throw new Error("El peso indicado en el código es inválido.");
  }

  const amount = encoded * 10 ** (2 - settings.amountDecimals);
  const quantity = roundQuantity(amount / product.price);
  if (
    amount > 0 &&
    quantity > 0 &&
    validQuantity(quantity, product.unit) &&
    lineAmount(product.price, quantity) === amount
  )
    return { product, quantity, amount };
  throw new Error(
    "El importe de la etiqueta no se puede cobrar con el precio actual. Revisá el precio o pesá el producto de nuevo.",
  );
}
