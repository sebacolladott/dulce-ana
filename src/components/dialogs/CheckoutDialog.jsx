import { useState } from "react";
import { accountPayment } from "@/lib/payments";
import { day } from "@/lib/display";
import { Input } from "@/components/ui/input";
import { DialogTitle } from "@/components/ui/dialog";
import {
  MixedPaymentFields,
  useMixedPayment,
} from "@/components/MixedPaymentFields";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { ShoppingBasket, Check, LoaderCircle } from "lucide-react";
import { amountCents, registerKey, editEntry } from "@/register-input";
import { Field } from "@/components/shared";
import { currency, types } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function CheckoutDialog() {
  const {
    total,
    shift,
    modal,
    selected,
    payment,
    mode,
    type,
    received,
    setReceived,
    newKey,
    data,
    busy,
    checkout,
  } = useApp();
  const mixed = useMixedPayment(total);
  const [dueDate, setDueDate] = useState(day);
  const mercadoPago = payment.startsWith("Mercado Pago ");
  const onAccount = payment === accountPayment;
  return (
    <>
      <span
        className="mb-3 inline-flex size-12 items-center justify-center rounded-xl border border-border bg-muted text-primary/60"
        data-empty-icon
      >
        <ShoppingBasket size={30} />
      </span>
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        Revisá tu venta
      </DialogTitle>
      <div className="my-3 text-4xl font-bold tracking-tight text-primary">
        {currency(total)}
      </div>
      <div className="my-4 space-y-3 [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&>div]:text-sm [&_span]:text-muted-foreground">
        <div>
          <span>Cliente</span>
          <b>{selected?.name || "Consumidor final"}</b>
        </div>
        <div>
          <span>Pago</span>
          <b>{payment}</b>
        </div>
        <div>
          <span>Comprobante</span>
          <b>{mode === "internal" ? "Venta interna" : types[type]}</b>
        </div>
      </div>
      {onAccount && (
        <Field label="Vencimiento del saldo">
          <Input
            type="date"
            min={day()}
            value={dueDate}
            onChange={(event) => {
              setDueDate(event.target.value);
              newKey();
            }}
          />
        </Field>
      )}
      {payment === "Mixto" && (
        <MixedPaymentFields
          mixed={mixed}
          total={total}
          onEdit={newKey}
          disabled={busy}
        />
      )}
      {payment === "Efectivo" && (
        <div className="rounded-lg border border-border bg-muted/40 p-3 [&>small]:mt-2 [&>small]:block [&>small]:text-amber-800 dark:[&>small]:text-amber-300">
          <Field label="Efectivo recibido (ARS)">
            <AmountInput
              data-cash-received
              type="text"
              inputMode="decimal"
              value={received}
              onChange={(e) => {
                const v = e.target.value.replace(",", ".");
                if (/^\d*(?:\.\d{0,2})?$/.test(v)) {
                  setReceived(v);
                  newKey();
                }
              }}
              onKeyDown={(e) => {
                const action = registerKey(e);
                if (!action || !["insert", "backspace"].includes(action.type))
                  return;
                e.preventDefault();
                const start = e.currentTarget.selectionStart,
                  end = e.currentTarget.selectionEnd;
                setReceived((previous) =>
                  editEntry(previous, action, start, end),
                );
                newKey();
              }}
            />
          </Field>
          <div className="flex flex-wrap gap-1 [&>button]:h-8 [&>button]:px-2 [&>button]:text-xs">
            <Button
              onClick={() => {
                setReceived(String(total / 100));
                newKey();
              }}
              variant="outline"
            >
              Exacto
            </Button>
            {[1000, 5000, 10000, 20000, 50000]
              .filter((n) => n * 100 >= total)
              .slice(0, 3)
              .map((n) => (
                <Button
                  key={n}
                  onClick={() => {
                    setReceived(String(n));
                    newKey();
                  }}
                  variant="outline"
                >
                  {currency(n * 100)}
                </Button>
              ))}
          </div>
          <div className="mt-3 flex items-center justify-between text-sm text-primary [&>strong]:text-2xl">
            <span>Vuelto</span>
            <strong className="font-semibold">
              {currency(Math.max(0, (amountCents(received) ?? 0) - total))}
            </strong>
          </div>
          {(amountCents(received) ?? 0) < total && (
            <small className="text-xs">
              Faltan {currency(total - (amountCents(received) ?? 0))} para
              completar el pago.
            </small>
          )}
        </div>
      )}
      <p className="my-3 rounded-lg border border-border bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">
        {mercadoPago
          ? "Dulce Ana registrará la venta cuando Mercado Pago confirme el importe."
          : onAccount
            ? "El importe queda pendiente en la cuenta del cliente. No se registra un cobro en caja."
            : mode === "internal"
              ? "Se registrará el cobro y se actualizarán las existencias de los productos con control de stock. Este registro no reemplaza una factura."
              : data.arca.environment === "homologation"
                ? "Se enviará una solicitud de prueba a ARCA. No tiene validez fiscal y no modifica caja ni stock."
                : "Se solicitará un CAE a ARCA para emitir una factura real."}
      </p>
      <Button
        data-confirm-checkout
        className="w-full"
        disabled={
          busy ||
          !shift ||
          (onAccount && (!selected || !dueDate || dueDate < day())) ||
          shift.id !== modal.shiftId ||
          (payment === "Mixto" && !mixed.valid) ||
          (payment === "Efectivo" &&
            (!received || (amountCents(received) ?? 0) < total))
        }
        onClick={() =>
          checkout(
            payment === "Mixto" ? mixed : undefined,
            onAccount ? dueDate : undefined,
          )
        }
        data-primary-action
        variant="default"
      >
        {busy ? (
          <LoaderCircle className="animate-spin" size={18} />
        ) : (
          <Check size={18} />
        )}
        {mercadoPago
          ? "Iniciar cobro"
          : `Confirmar ${mode === "internal" ? "venta" : "emisión"}`}{" "}
        · Enter / F9
      </Button>
    </>
  );
}
