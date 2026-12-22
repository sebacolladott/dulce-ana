import { lineAmount, roundQuantity, validQuantity } from './catalog.js';

export const money = value => Math.round(Number(value) * 100);
export function assert(ok, message) { if (!ok) throw new Error(message); }
export function text(value, max = 120) { return String(value ?? '').trim().slice(0, max); }
export function validCuit(value) {
  const s = String(value).replace(/\D/g, '');
  if (s.length !== 11) return false;
  const n = 11 - [...s.slice(0,10)].reduce((a,c,i) => a + Number(c) * [5,4,3,2,7,6,5,4,3,2][i],0) % 11;
  return Number(s[10]) === (n === 11 ? 0 : n === 10 ? 9 : n);
}
export function calculate(items, products, discount = 0, controlStock = true) {
  assert(Array.isArray(items) && items.length > 0 && items.length <= 200, 'Agregá productos a la venta.');
  assert(Number.isInteger(discount) && discount >= 0 && discount <= 100, 'Descuento inválido.');
  const quantities = new Map();
  const manual = [];
  for (const item of items) {
    if(item.manual){
      assert(Number.isInteger(item.qty) && item.qty > 0 && item.qty <= 100000, 'Cantidad inválida.');
      assert(text(item.name)&&Number.isSafeInteger(item.price)&&item.price>0&&item.price<=10000000000&&[0,10.5,21,27].includes(item.vat),'Artículo libre inválido.');
      assert(typeof item.id==='string'&&item.id.startsWith('manual-')&&!manual.some(l=>l.id===item.id),'Identificador de artículo libre inválido.');
      const total=Math.round(item.price*item.qty*(100-discount)/100),net=Math.round(total/(1+item.vat/100));assert(Number.isSafeInteger(total)&&total>0,'Importe inválido.');
      manual.push({id:item.id,manual:true,name:text(item.name),qty:item.qty,price:item.price,vat:item.vat,total,net,tax:total-net});continue;
    }
    const product = products.find(p => p.id === item.id);
    assert(validQuantity(item.qty, product?.unit) && item.qty > 0 && item.qty <= 100000, 'Cantidad inválida.');
    assert(product, 'El producto ya no existe.');
    if (item.scalePrice !== undefined || item.scaleExpectedTotal !== undefined) {
      assert(item.scalePrice === product.price && item.scaleExpectedTotal === lineAmount(product.price, item.qty),
        'Cambió el precio de la etiqueta. Volvé a escanear el producto.');
    }
    quantities.set(item.id, roundQuantity((quantities.get(item.id) || 0) + item.qty));
  }
  return [...quantities].map(([id,qty]) => {
    const p = products.find(p => p.id === id);
    const stockTracked = controlStock && p.stockTracked !== false;
    assert(qty <= 100000, 'Cantidad inválida.');
    assert(!stockTracked || p.stock >= qty, `Stock insuficiente: ${p?.name || id}.`);
    const total = lineAmount(p.price, qty, discount);
    const net = Math.round(total / (1 + p.vat / 100));
    assert(Number.isSafeInteger(total) && total > 0, 'Importe inválido.');
    return {id, stockTracked, unit:p.unit, name:p.name, sku:p.sku, qty, price:p.price, vat:p.vat, total, net, tax:total-net};
  }).concat(manual);
}
export function fiscalTotals(lines, type) {
  const total = lines.reduce((a,l)=>a+l.total,0);
  const net = [11,12,13].includes(type) ? total : lines.reduce((a,l)=>a+l.net,0);
  const groups = new Map();
  if (![11,12,13].includes(type)) for (const l of lines) {
    const group = groups.get(l.vat) || {id: {'0':3,'10.5':4,'21':5,'27':6}[l.vat],base:0,tax:0};
    assert(group.id, 'Alícuota no soportada.'); group.base += l.net; group.tax += l.tax; groups.set(l.vat,group);
  }
  return {total,net,tax:total-net,groups:[...groups.values()]};
}
export function localDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
}
