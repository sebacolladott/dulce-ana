export const accountPayment = "Cuenta corriente";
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
