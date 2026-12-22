export const documentNames = {
  1: "Factura A",
  6: "Factura B",
  11: "Factura C",
  2: "Nota de débito A",
  7: "Nota de débito B",
  12: "Nota de débito C",
  3: "Nota de crédito A",
  8: "Nota de crédito B",
  13: "Nota de crédito C",
};
export const vatNames = {
  1: "IVA Responsable Inscripto",
  4: "IVA Sujeto Exento",
  5: "Consumidor Final",
  6: "Responsable Monotributo",
  13: "Monotributista Social",
};
export const issuerNames = {
  responsable: "IVA Responsable Inscripto",
  monotributo: "Responsable Monotributo",
  exento: "IVA Sujeto Exento",
};
export function qrPayload(s) {
  if (s.example || s.status !== "authorized" || !s.cae || !s.number)
    return null;
  return {
    ver: 1,
    fecha: s.date,
    cuit: Number(s.config.cuit),
    ptoVta: s.config.pos,
    tipoCmp: s.type,
    nroCmp: s.number,
    importe: Math.abs(s.total) / 100,
    moneda: "PES",
    ctz: 1,
    tipoDocRec: s.customer.docType,
    nroDocRec: Number(s.customer.doc),
    tipoCodAut: "E",
    codAut: Number(s.cae),
  };
}
export function qrUrl(s) {
  const p = qrPayload(s);
  return p
    ? "https://www.arca.gob.ar/fe/qr/?p=" + btoa(JSON.stringify(p))
    : null;
}
export function fiscalAmounts(s) {
  const isC = [11, 12, 13].includes(s.type);
  const total = Math.abs(s.total);
  const net = isC
    ? total
    : s.lines.reduce((sum, l) => sum + Math.abs(l.net), 0);
  return { total, net, tax: total - net };
}
