import {
  MixedPaymentFields,
  useMixedPayment,
} from "@/components/MixedPaymentFields";
import { AmountInput } from "@/components/ui/amount-input";
import { can } from "@/lib/permissions";
import { registerKey, editEntry } from "@/register-input";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useApp } from "@/app/AppContext";
import { request } from "@/lib/api";
import { uuid } from "@/lib/uuid";
import { currency } from "@/lib/display";
export default function CafeCheckout({ order, selection, dinerId, onClose }) {
  const {
    data,
    shift,
    busy,
    run,
    refresh,
    setModal,
    print,
    notify,
    completeCheckout,
  } = useApp();
  const [payment, setPayment] = useState("Efectivo"),
    [mode, setMode] = useState("internal"),
    [customerId, setCustomer] = useState(""),
    [discount, setDiscount] = useState(0),
    [received, setReceived] = useState(""),
    [requestId] = useState(uuid);
  const selected = order.lines.filter((l) => selection[l.id] > 0),
    total = selected.reduce(
      (n, l) =>
        n +
        Math.round(
          (l.price * Number(selection[l.id]) * (100 - discount)) / 100,
        ),
      0,
    );
  const customer = data.customers.find((c) => c.id === customerId),
    type =
      data.config.regime === "responsable"
        ? [1, 6].includes(customer?.vatId)
          ? 1
          : 6
        : 11;
  const cash = Math.round(Number(received.replace(",", ".")) * 100);
  const mixed = useMixedPayment(total);
  const enough =
    payment === "Mixto"
      ? mixed.valid
      : payment !== "Efectivo" ||
        (received !== "" && Number.isFinite(cash) && cash >= total);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>
          Cobrar pedido #{order.number}
          {dinerId
            ? " · " + order.diners?.find((d) => d.id === dinerId)?.name
            : ""}
        </DialogTitle>
        <DialogDescription>
          Se cobran únicamente las cantidades seleccionadas. El resto de la
          cuenta permanece abierto.
        </DialogDescription>
        <p className="text-3xl font-bold text-primary">{currency(total)}</p>
        <p className="text-xs">
          {selected.map((l) => `${selection[l.id]} × ${l.name}`).join(" · ")}
        </p>
        <form
          className="space-y-3"
          onKeyDown={(e) => {
            if (e.key === "F9") {
              e.preventDefault();
              e.currentTarget.requestSubmit();
            }
          }}
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || !shift || !enough || total <= 0) return;
            run(async () => {
              try {
                const sale = await request("/sales", {
                  id: requestId,
                  shiftId: shift.id,
                  cafeOrderId: order.id,
                  cafeVersion: order.version,
                  cafeDinerId: dinerId || undefined,
                  cafeItems: selected.map((l) => ({
                    id: l.id,
                    qty: Number(selection[l.id]),
                  })),
                  mode,
                  payment,
                  customerId,
                  type,
                  discount,
                  payments: payment === "Mixto" ? mixed.payments : undefined,
                  received:
                    payment === "Mixto"
                      ? mixed.received
                      : payment === "Efectivo"
                        ? cash
                        : undefined,
                });
                await refresh();
                onClose();
                if (sale.mercadoPagoOrder) {
                  const paymentOrder = sale.mercadoPagoOrder;
                  if (paymentOrder.sale)
                    await completeCheckout(paymentOrder.sale);
                  else setModal({ kind: "mercado-pago", order: paymentOrder });
                  return;
                }
                setModal({ kind: "receipt", sale });
                if (
                  data.printing?.autoPrint &&
                  ["internal", "authorized"].includes(sale.status)
                )
                  print(sale, sale.ticket, false, { automatic: true });
                notify(
                  sale.environment === "homologation"
                    ? "Prueba de ARCA: el pedido sigue sin cobrar."
                    : sale.status === "pending"
                      ? "Pago pendiente: consultá ARCA desde Comprobantes."
                      : sale.status === "rejected"
                        ? "ARCA rechazó el comprobante; el pedido sigue abierto."
                        : "Cobro registrado.",
                  ["pending", "rejected"].includes(sale.status),
                );
              } catch (e) {
                await refresh();
                throw e;
              }
            });
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Medio de pago">
              <NativeSelect
                value={payment}
                onChange={(e) => setPayment(e.target.value)}
              >
                {[
                  "Efectivo",
                  "Débito",
                  "Crédito",
                  "Transferencia",
                  "Mixto",
                  ...((mode === "internal" ||
                    data.arca.environment === "production") &&
                  data.mercadoPago?.qr
                    ? ["Mercado Pago QR"]
                    : []),
                  ...((mode === "internal" ||
                    data.arca.environment === "production") &&
                  data.mercadoPago?.point
                    ? ["Mercado Pago Point"]
                    : []),
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Descuento (%)">
              <Input
                type="number"
                min="0"
                max="99"
                value={discount}
                disabled={!can(data, "admin")}
                onChange={(e) => setDiscount(Number(e.target.value))}
              />
            </Field>
          </div>
          <Field label="Cliente del comprobante">
            <NativeSelect
              value={customerId}
              onChange={(e) => setCustomer(e.target.value)}
            >
              <option value="">Consumidor final</option>
              {data.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Comprobante">
            <NativeSelect
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                if (
                  e.target.value === "fiscal" &&
                  data.arca.environment !== "production" &&
                  payment.startsWith("Mercado Pago ")
                )
                  setPayment("Efectivo");
              }}
            >
              <option value="internal">Ticket interno</option>
              <option value="fiscal">
                Factura ARCA ·{" "}
                {data.arca.environment === "homologation"
                  ? "prueba sin cobrar pedido"
                  : "producción"}
              </option>
            </NativeSelect>
          </Field>
          {mode === "fiscal" &&
            data.arca.environment !== "production" &&
            (data.mercadoPago?.qr || data.mercadoPago?.point) && (
              <p className="text-xs text-muted-foreground">
                Para usar Mercado Pago con factura, ARCA debe estar en
                producción.
              </p>
            )}
          {payment === "Mixto" && (
            <MixedPaymentFields mixed={mixed} total={total} disabled={busy} />
          )}
          {payment === "Efectivo" && (
            <>
              <Field label="Importe recibido">
                <AmountInput
                  inputMode="decimal"
                  onKeyDown={(e) => {
                    const action = registerKey(e);
                    if (
                      action &&
                      ["insert", "backspace"].includes(action.type)
                    ) {
                      e.preventDefault();
                      setReceived(
                        editEntry(
                          received,
                          action,
                          e.currentTarget.selectionStart,
                          e.currentTarget.selectionEnd,
                        ),
                      );
                    }
                  }}
                  value={received}
                  onChange={(e) => {
                    if (/^\d*([.,]\d{0,2})?$/.test(e.target.value))
                      setReceived(e.target.value);
                  }}
                  autoFocus
                  required
                />
              </Field>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReceived(String(total / 100))}
              >
                Importe exacto
              </Button>
              <p>
                Vuelto:{" "}
                <strong>{currency(Math.max(0, cash - total) || 0)}</strong>
              </p>
            </>
          )}
          {!shift && (
            <p className="text-destructive">Abrí la caja antes de cobrar.</p>
          )}
          <Button
            disabled={busy || !enough || !shift || total <= 0}
            type="submit"
            className="w-full"
          >
            Confirmar cobro
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
