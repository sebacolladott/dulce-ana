import { assert } from "./domain.js";

export const paymentMethods = [
  "Efectivo",
  "Débito",
  "Crédito",
  "Transferencia",
];
export const salePayments = (sale) =>
  sale.payments || [{ method: sale.payment, amount: sale.total }];
export const paymentAmount = (sale, method) =>
  salePayments(sale).find((entry) => entry.method === method)?.amount ?? 0;

export function validPaymentSplit(payments, total) {
  return (
    total !== 0 &&
    Array.isArray(payments) &&
    payments.length >= 2 &&
    payments.length <= paymentMethods.length &&
    payments.every(
      (entry) =>
        entry &&
        paymentMethods.includes(entry.method) &&
        Number.isSafeInteger(entry.amount) &&
        Math.sign(entry.amount) === Math.sign(total),
    ) &&
    new Set(payments.map((entry) => entry.method)).size === payments.length &&
    payments.reduce((sum, entry) => sum + BigInt(entry.amount), 0n) ===
      BigInt(total)
  );
}

function paymentFields(entries) {
  return entries.length === 1
    ? { payment: entries[0].method }
    : { payment: "Mixto", payments: entries };
}

export function checkoutPayments(body, total) {
  const entries =
    body.payments === undefined
      ? [{ method: body.payment, amount: total }]
      : body.payments;
  assert(
    body.payments === undefined
      ? paymentMethods.includes(body.payment)
      : validPaymentSplit(entries, total),
    "Los medios de pago deben ser únicos y sumar el total del comprobante.",
  );
  const result = paymentFields(
    entries.map(({ method, amount }) => ({ method, amount })),
  );
  const cash = paymentAmount({ ...result, total }, "Efectivo");
  if (!cash) return result;
  const received = body.received ?? cash;
  assert(
    Number.isSafeInteger(received) && received >= cash,
    "El efectivo recibido no alcanza para la parte en efectivo.",
  );
  return { ...result, received, change: received - cash };
}

export function refundPayments(original, amount, earlier = []) {
  assert(
    Number.isSafeInteger(amount) && amount > 0,
    "Importe de reintegro inválido.",
  );
  const available = salePayments(original)
    .map((entry) => ({
      ...entry,
      amount:
        entry.amount +
        earlier.reduce(
          (sum, note) => sum + paymentAmount(note, entry.method),
          0,
        ),
    }))
    .filter((entry) => entry.amount > 0);
  const total = available.reduce((sum, entry) => sum + entry.amount, 0);
  assert(
    amount <= total,
    "El reintegro supera el saldo de los medios originales.",
  );
  let cumulative = 0n;
  let allocated = 0n;
  const refund = available.flatMap(({ method, amount: balance }) => {
    cumulative += BigInt(balance);
    const next =
      (cumulative * BigInt(amount) + BigInt(total) / 2n) / BigInt(total);
    const difference = Number(next - allocated);
    allocated = next;
    return difference > 0 ? [{ method, amount: -difference }] : [];
  });
  return paymentFields(refund);
}
