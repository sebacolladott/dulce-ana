export function suggestedPrice(product, mode, input, step) {
  if (!/^-?\d{1,3}([.,]\d{1,2})?$/.test(input)) return null;
  const rate = Math.round(Number(input.replace(",", ".")) * 100);
  let price;
  if (mode === "margin") {
    if (rate < 0 || rate >= 10000 || !product.unitCost) return null;
    price = Math.ceil((product.unitCost * 10000) / (10000 - rate));
  } else {
    if (rate <= -10000) return null;
    price = Math.round((product.price * (10000 + rate)) / 10000);
  }
  price = Math.ceil(price / step) * step;
  return price > 0 && price <= 10000000000 ? price : null;
}
