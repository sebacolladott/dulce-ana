import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import { DialogTitle } from "@/components/ui/dialog";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/shared";
import { paymentMethods } from "@/lib/payments";
import { currency } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function CloseCashDialog() {
  const { modal, cash, save, busy, data, setModal, go } = useApp();
  const [counts, setCounts] = useState({});
  const expected = { Efectivo: cash, ...data.cashSummary?.expected };
  const pending = data.mercadoPago?.pending;
  return (
    <>
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        Cerrar caja
      </DialogTitle>
      <p className="text-xs text-muted-foreground">
        Efectivo esperado: {currency(cash)}
      </p>
      {pending && (
        <div className="rounded-lg border p-3 text-sm">
          Esta caja tiene un cobro Mercado Pago pendiente.
          <Button
            size="sm"
            variant="outline"
            onClick={() => setModal({ kind: "mercado-pago", order: pending })}
          >
            Retomar cobro
          </Button>
        </div>
      )}
      {data.cashSummary?.mercadoPago &&
        Object.entries(data.cashSummary.mercadoPago)
          .filter(([, summary]) => summary.gross || summary.refunds)
          .map(([channel, summary]) => (
            <p key={channel} className="text-sm">
              {channel === "qr" ? "QR" : "Point"} · Reintegros conciliados{" "}
              {currency(summary.refunds)} · Neto {currency(summary.net)}
            </p>
          ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setModal(null);
          go("invoices");
        }}
      >
        Revisar cobros y reintegros en Comprobantes
      </Button>
      <form
        onSubmit={(e) =>
          save(e, "/shifts/close", (v) => ({
            shiftId: modal.shiftId,
            counted: Math.round(Number(v.counted) * 100),
            countedByMethod: Object.fromEntries(
              paymentMethods
                .slice(1)
                .filter((method) => v[method] !== "")
                .map((method) => [method, Math.round(Number(v[method]) * 100)]),
            ),
          }))
        }
        className="min-w-0"
      >
        <Field label="Efectivo contado (ARS)">
          <AmountInput
            name="counted"
            type="number"
            min="0"
            step="0.01"
            required
            onChange={(event) =>
              setCounts({ ...counts, Efectivo: event.target.value })
            }
            autoFocus
          />
        </Field>
        <div className="grid gap-x-3 sm:grid-cols-2">
          {paymentMethods.slice(1).map((method) => (
            <Field
              key={method}
              label={`${method} contado`}
              description={`Esperado: ${currency(data.cashSummary?.expected?.[method])}`}
            >
              <AmountInput
                name={method}
                type="number"
                min="0"
                step=".01"
                onChange={(event) =>
                  setCounts({ ...counts, [method]: event.target.value })
                }
              />
            </Field>
          ))}
        </div>
        {!!Object.keys(counts).length && (
          <dl className="mb-4 grid gap-2 sm:grid-cols-2">
            {Object.entries(counts)
              .filter(([, value]) => value !== "")
              .map(([method, value]) => (
                <div key={method} className="rounded-lg border p-2 text-sm">
                  <dt>{method} · Diferencia</dt>
                  <dd className="font-semibold">
                    {currency(
                      Math.round(Number(value) * 100) - (expected[method] ?? 0),
                    )}
                  </dd>
                </div>
              ))}
          </dl>
        )}
        <Button
          type="submit"
          disabled={busy || !!pending}
          className="ml-auto flex"
          data-primary-action
          variant="default"
        >
          <LockKeyhole aria-hidden="true" /> Confirmar cierre
        </Button>
      </form>
    </>
  );
}
