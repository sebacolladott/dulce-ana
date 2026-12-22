import { useState } from "react";
import { AmountInput } from "@/components/ui/amount-input";
import { Field } from "@/components/shared";
import { currency } from "@/lib/display";
import { paymentMethods } from "@/lib/payments";
import { amountCents } from "@/register-input";

export function useMixedPayment(total) {
  const [amounts, setAmounts] = useState({});
  const [cashReceived, setCashReceived] = useState("");
  const payments = paymentMethods.flatMap((method) => {
    const value = amounts[method]?.trim();
    return value ? [{ method, amount: amountCents(value) }] : [];
  });
  const assigned = payments.reduce(
    (sum, entry) => sum + (entry.amount || 0),
    0,
  );
  const cash =
    payments.find((entry) => entry.method === "Efectivo")?.amount || 0;
  const received = cash
    ? cashReceived.trim()
      ? amountCents(cashReceived)
      : cash
    : undefined;
  const invalid = payments.some((entry) => !(entry.amount > 0));
  const valid =
    payments.length > 1 &&
    assigned === total &&
    !invalid &&
    (!cash || received >= cash);
  return {
    amounts,
    setAmounts,
    cashReceived,
    setCashReceived,
    payments,
    received,
    cash,
    assigned,
    invalid,
    valid,
  };
}

export function MixedPaymentFields({ mixed, total, onEdit, disabled }) {
  const difference = total - mixed.assigned;
  function edit(action) {
    action();
    onEdit?.();
  }
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 rounded-lg border border-border bg-muted/40 p-3"
    >
      <legend className="px-1 text-sm font-semibold">
        Distribución del cobro
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {paymentMethods.map((method) => (
          <Field key={method} label={method}>
            <AmountInput
              value={mixed.amounts[method] || ""}
              placeholder="0,00"
              onChange={(event) => {
                const value = event.target.value;
                edit(() =>
                  mixed.setAmounts((amounts) => ({
                    ...amounts,
                    [method]: value,
                  })),
                );
              }}
            />
          </Field>
        ))}
      </div>
      <p role="status" className="text-sm">
        {mixed.invalid
          ? "Revisá los importes ingresados."
          : difference > 0
            ? `Faltan ${currency(difference)}`
            : difference < 0
              ? `Sobran ${currency(-difference)}`
              : mixed.payments.filter((entry) => entry.amount > 0).length < 2
                ? "Usá al menos dos medios."
                : "Importe distribuido"}
      </p>
      {mixed.cash > 0 && (
        <>
          <Field label="Efectivo recibido">
            <AmountInput
              placeholder={String(mixed.cash / 100)}
              value={mixed.cashReceived}
              onChange={(event) => {
                const value = event.target.value;
                edit(() => mixed.setCashReceived(value));
              }}
            />
          </Field>
          <p className="text-sm">
            {mixed.received >= mixed.cash
              ? `Vuelto ${currency(mixed.received - mixed.cash)}`
              : "El efectivo recibido no alcanza."}
          </p>
        </>
      )}
    </fieldset>
  );
}
