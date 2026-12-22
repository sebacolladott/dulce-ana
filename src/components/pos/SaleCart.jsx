import { accountPayment, paymentMethods } from "@/lib/payments";
import { formatQuantity, unitInfo } from "@catalog";
import { Label } from "@/components/ui/label";
import { can } from "@/lib/permissions";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  ShoppingBasket,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  CreditCard,
} from "lucide-react";
import { Field, Empty } from "@/components/shared";
import { currency, types } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function SaleCart({ basket }) {
  const {
    cart,
    setModal,
    customer,
    setCustomer,
    newKey,
    data,
    lines,
    quantity,
    subtotal,
    pricing,
    discount,
    setDiscount,
    total,
    payment,
    setPayment,
    mode,
    setMode: updateMode,
    type,
    busy,
    shift,
    openCheckout,
  } = useApp();
  function setMode(next) {
    if (
      next !== "internal" &&
      data.arca.environment !== "production" &&
      payment.startsWith("Mercado Pago ")
    )
      setPayment("Efectivo");
    updateMode(next);
  }
  return (
    <aside
      ref={basket}
      className="pan-cart flex flex-col [&>div:first-child]:border-b [&>div:first-child]:border-border [&>div:first-child]:py-3 min-w-0 overflow-hidden pan-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 [&_p]:mt-1 [&_p]:text-xs [&_p]:text-muted-foreground">
        <h3 className="font-heading text-sm font-semibold">
          Venta actual{" "}
          <span className="ml-2 rounded bg-secondary px-2 py-1 text-xs text-primary">
            {cart.length}
          </span>
        </h3>
        <Button
          className="size-8 shrink-0 p-1 text-muted-foreground"
          disabled={!cart.length}
          title="Vaciar venta"
          aria-label="Vaciar venta"
          onClick={() =>
            setModal({
              kind: "cancel-sale",
            })
          }
          variant="ghost"
        >
          <Trash2 size={17} />
        </Button>
      </div>
      <div className="px-3 pt-3">
        <Field label="Cliente">
          <NativeSelect
            value={customer}
            onChange={(e) => {
              setCustomer(e.target.value);
              if (!e.target.value && payment === accountPayment)
                setPayment("Efectivo");
              newKey();
            }}
            data-customer-select
          >
            <option value="">Consumidor final</option>
            {data.customers.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <div className="pan-cart-lines min-h-16 flex-1 overflow-y-auto px-3 [&_[data-empty]]:py-3 [&_[data-empty]_p]:hidden [&_[data-empty-icon]]:hidden">
        {lines.length ? (
          lines.map((p) => (
            <div
              className="grid grid-cols-[1fr_auto] gap-1.5 border-b border-border py-2 [&_strong]:text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground [&>b]:text-xs"
              key={p.id}
            >
              <div>
                <strong className="font-semibold">{p.name}</strong>
                <small className="text-xs">
                  {currency(p.price)} / {unitInfo(p.unit).symbol}
                </small>
              </div>
              <b>{currency(pricing.amounts.get(p.id))}</b>
              {unitInfo(p.unit).step < 1 ? (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setModal({
                        kind: "product-quantity",
                        item: p,
                        quantity: p.qty,
                      })
                    }
                  >
                    {formatQuantity(p.qty, p.unit)}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar ${p.name}`}
                    onClick={() => quantity(p.id, -p.qty)}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 justify-self-start rounded-md border border-border [&>button]:h-6 [&>button]:border-0 [&>button]:px-1.5 [&>span]:text-xs">
                  <Button
                    aria-label={`Restar ${p.name}`}
                    onClick={() => quantity(p.id, -1)}
                    variant="outline"
                  >
                    <Minus size={13} />
                  </Button>
                  <span>{formatQuantity(p.qty, p.unit)}</span>
                  <Button
                    aria-label={`Sumar ${p.name}`}
                    onClick={() => quantity(p.id, 1)}
                    variant="outline"
                  >
                    <Plus size={13} />
                  </Button>
                </div>
              )}
            </div>
          ))
        ) : (
          <Empty
            icon={ShoppingBasket}
            title="Tu venta está vacía"
            description="Seleccioná productos del catálogo para empezar."
          />
        )}
      </div>
      <div className="shrink-0 border-t border-border bg-muted/20 p-3 [&_label]:mb-2">
        <div className="mb-2 flex items-center justify-between gap-3 text-xs text-muted-foreground [&>input]:h-7 [&>input]:w-16 [&>input]:p-1 [&>input]:text-right">
          <span>Subtotal</span>
          <span>{currency(subtotal)}</span>
        </div>
        {pricing.applied.map((rule) => (
          <div
            key={rule.id}
            className="mb-2 flex justify-between gap-2 text-xs text-primary"
          >
            <span>
              {rule.name} × {rule.count}
            </span>
            <strong>−{currency(rule.savings)}</strong>
          </div>
        ))}
        <div className="mb-2 flex items-center justify-between gap-3 text-xs text-muted-foreground [&>input]:h-7 [&>input]:w-16 [&>input]:p-1 [&>input]:text-right">
          <Label htmlFor="discount">Descuento (%)</Label>
          <Input
            id="discount"
            disabled={!can(data, "admin")}
            type="number"
            min="0"
            max="99"
            step="1"
            value={discount}
            onChange={(e) => {
              setDiscount(
                Math.max(0, Math.min(99, Math.round(Number(e.target.value)))),
              );
              newKey();
            }}
          />
        </div>
        <div className="mb-2 flex items-center justify-between gap-3 text-xs text-muted-foreground [&>input]:h-7 [&>input]:w-16 [&>input]:p-1 [&>input]:text-right border-t border-dashed border-border pt-2 text-base font-semibold text-primary [&>strong]:text-2xl">
          <span>Total</span>
          <strong className="font-semibold">{currency(total)}</strong>
        </div>
        <Field label="Medio de pago">
          <NativeSelect
            value={payment}
            onChange={(e) => {
              setPayment(e.target.value);
              newKey();
            }}
          >
            {[
              ...paymentMethods,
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
              ...(customer && mode === "internal" ? [accountPayment] : []),
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </NativeSelect>
        </Field>
        <div className="mb-2 flex gap-1 rounded-md bg-muted p-1 [&>button]:h-8 [&>button]:flex-1 [&>button]:px-1 [&>button]:text-[10px]">
          <Button
            onClick={() => {
              setMode("internal");
              newKey();
            }}
            aria-pressed={mode === "internal"}
            variant={mode === "internal" ? "default" : "outline"}
          >
            Venta interna
          </Button>
          <Button
            onClick={() => {
              setMode("fiscal");
              if (payment === accountPayment) setPayment("Efectivo");
              newKey();
            }}
            aria-pressed={mode === "fiscal"}
            variant={mode === "fiscal" ? "default" : "outline"}
          >
            {types[type]} · ARCA
          </Button>
        </div>
        <small className="mb-2 block text-[10px] leading-relaxed text-muted-foreground">
          {mode === "internal"
            ? "Registro interno. No es un comprobante fiscal."
            : data.arca.environment === "homologation"
              ? "Prueba sin validez fiscal. No afecta caja ni stock."
              : "Emisión fiscal real. Se solicitará autorización a ARCA."}
        </small>
        {mode === "fiscal" &&
          data.arca.environment !== "production" &&
          (data.mercadoPago?.qr || data.mercadoPago?.point) && (
            <p className="text-xs text-muted-foreground">
              Para usar Mercado Pago con factura, ARCA debe estar en producción.
            </p>
          )}
        <Button
          className="w-full min-h-11 text-sm"
          disabled={!cart.length || busy || !shift}
          onClick={() => openCheckout()}
          data-checkout
          data-primary-action
          variant="default"
        >
          <CreditCard size={18} />
          Revisar y cobrar · F9 <ArrowRight size={18} />
        </Button>
        {!shift && (
          <Button
            className="h-auto p-0 text-xs text-primary hover:text-primary/80"
            disabled={busy}
            onClick={() => setModal({ kind: "open-cash" })}
            variant="ghost"
          >
            Abrir caja <ArrowRight size={14} />
          </Button>
        )}
      </div>
    </aside>
  );
}
