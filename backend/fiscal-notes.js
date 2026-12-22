import { quantityUnits, roundQuantity, validQuantity } from "./catalog.js";
import { assert } from "./domain.js";

const noteTypes = {
  1: { credit: 3, debit: 2 },
  6: { credit: 8, debit: 7 },
  11: { credit: 13, debit: 12 },
};

export const noteType = (invoice, kind) => noteTypes[invoice.type]?.[kind];

const prorate = (amount, part, whole) =>
  Number((BigInt(amount) * BigInt(part) + BigInt(whole) / 2n) / BigInt(whole));

export function creditBalance(invoice, notes) {
  const balance = invoice.lines.map(({ qty, total, net }) => ({
    qty,
    total,
    net,
  }));
  if (invoice.creditId && !notes.some((note) => note.id === invoice.creditId)) {
    // An older credit marker without its record cannot be safely credited again.
    return balance.map(() => ({ qty: 0, total: 0, net: 0 }));
  }
  for (const note of notes) {
    if (!["authorized", "pending"].includes(note.status)) continue;
    note.lines.forEach((line, index) => {
      const remaining = balance[line.invoiceLine ?? index];
      if (!remaining) return;
      remaining.qty = roundQuantity(remaining.qty - (line.creditQty ?? line.qty));
      remaining.total -= line.total;
      remaining.net -= line.net;
    });
  }
  return balance;
}

export function salesWithCreditBalances(sales) {
  const byInvoice = new Map();
  for (const sale of sales) {
    if (sale.kind !== "credit") continue;
    if (!byInvoice.has(sale.parentId)) byInvoice.set(sale.parentId, []);
    byInvoice.get(sale.parentId).push(sale);
  }
  return sales.map((sale) => {
    if (sale.status !== "authorized" || !noteType(sale, "credit")) return sale;
    const notes = byInvoice.get(sale.id) || [];
    const activeCredit = notes.find((note) => note.status !== "rejected");
    return {
      ...sale,
      creditId: sale.creditId || activeCredit?.id,
      creditBalance: creditBalance(sale, notes),
    };
  });
}

export function creditLines(invoice, notes, body) {
  const balance = creditBalance(invoice, notes);
  let items = body.items;
  if (items === undefined) {
    assert(
      !notes.some((note) => note.status !== "rejected"),
      "Ya hay créditos asociados. Actualizá Dulce Ana y seleccioná el saldo a acreditar.",
    );
    items = balance.flatMap((line, index) =>
      line.total > 0 ? [{ index, qty: line.qty }] : [],
    );
  }
  assert(
    Array.isArray(items) && items.length > 0 && items.length <= balance.length,
    "Seleccioná al menos una línea de la factura.",
  );
  const used = new Set();
  return items.map((item) => {
    assert(item && typeof item === "object", "Línea de crédito inválida.");
    const { index, qty, amount } = item;
    assert(
      Number.isInteger(index) && balance[index] && !used.has(index),
      "Seleccioná líneas únicas de la factura original.",
    );
    used.add(index);
    const remaining = balance[index];
    const source = invoice.lines[index];
    assert(remaining.total > 0, "Esta línea ya se acreditó por completo.");
    const byAmount = amount !== undefined;
    if (byAmount) {
      assert(
        qty === undefined &&
          Number.isSafeInteger(amount) &&
          amount > 0 &&
          amount <= remaining.total,
        "El importe supera el saldo acreditable o es inválido.",
      );
      assert(
        body.restock !== true,
        "Una bonificación por importe no repone unidades.",
      );
    } else {
      assert(
        validQuantity(qty, source.unit) && qty > 0 && qty <= remaining.qty,
        "La cantidad supera el saldo acreditable o es inválida.",
      );
    }
    const total = byAmount
      ? amount
      : prorate(remaining.total, quantityUnits(qty), quantityUnits(remaining.qty));
    assert(total > 0, "El ajuste debe ser de al menos un centavo.");
    const net = prorate(remaining.net, total, remaining.total);
    return {
      ...source,
      invoiceLine: index,
      creditQty: byAmount ? 0 : qty,
      unit: byAmount ? undefined : source.unit,
      qty: byAmount ? 1 : qty,
      price: Math.round(total / (byAmount ? 1 : qty)),
      total,
      net,
      tax: total - net,
    };
  });
}

export function debitLines(invoice, { amount, vat }, reason) {
  assert(
    Number.isSafeInteger(amount) && amount > 0 && amount <= 10000000000,
    "Ingresá un importe válido para la nota de débito.",
  );
  if (invoice.type === 11) vat = 0;
  else
    assert(
      [0, 10.5, 21, 27].includes(vat) &&
        invoice.lines.some((line) => line.vat === vat),
      "Elegí una alícuota de la factura asociada.",
    );
  const net = Math.round(amount / (1 + vat / 100));
  return [
    {
      id: "debit",
      manual: true,
      name: reason,
      qty: 1,
      price: amount,
      vat,
      total: amount,
      net,
      tax: amount - net,
    },
  ];
}
