import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CreditCard, QrCode, RefreshCw } from "lucide-react";
import { request } from "@/lib/api";
import { currency } from "@/lib/display";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { useApp } from "@/app/AppContext";

export default function MercadoPagoDialog() {
  const { modal, run, busy, completeCheckout, refresh, failCheckout } =
    useApp();
  const [order, setOrder] = useState(modal.order);
  const [qr, setQr] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    let active = true;
    if (order.qr && order.state === "pending") {
      QRCode.toDataURL(order.qr, { width: 320, margin: 4 })
        .then((image) => {
          if (active) setQr(image);
        })
        .catch(() => {
          if (active) setQr(null);
        });
    }
    return () => {
      active = false;
    };
  }, [order.qr, order.state]);

  async function update(action) {
    const next = await request(`/mercado-pago/${order.id}/${action}`, {});
    setOrder(next);
    if (next.sale) await completeCheckout(next.sale);
    else if (next.state !== "pending") {
      failCheckout(next.id);
      await refresh();
    }
  }

  useEffect(() => {
    if (order.state !== "pending" || busy || confirmCancel) return;
    const timer = setTimeout(() => run(() => update("status")), 4000);
    return () => clearTimeout(timer);
  }, [order, busy, confirmCancel]);

  const isQR = order.channel === "qr";
  const Icon = isQR ? QrCode : CreditCard;
  return (
    <>
      <DialogTitle className="flex items-center gap-2 pr-10">
        <Icon aria-hidden="true" /> Mercado Pago{" "}
        {isQR ? "QR dinámico" : "Point"}
      </DialogTitle>
      <p className="text-3xl font-bold">{currency(order.total)}</p>
      <p role="status" className="text-sm text-muted-foreground">
        {order.message ||
          (isQR
            ? "Escaneá el QR para pagar."
            : "Completá el pago en la terminal Point.")}
      </p>
      {isQR && qr && order.state === "pending" && (
        <img
          src={qr}
          alt="Código QR de Mercado Pago para este cobro"
          className="mx-auto aspect-square w-full max-w-64 rounded-lg bg-white"
        />
      )}
      {order.state === "pending" && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => run(() => update("status"))}
          >
            <RefreshCw aria-hidden="true" /> Consultar estado
          </Button>
          {!confirmCancel ? (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setConfirmCancel(true)}
            >
              Cancelar cobro
            </Button>
          ) : (
            <>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  setConfirmCancel(false);
                  void run(() => update("cancel"));
                }}
              >
                Confirmar cancelación
              </Button>
              <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
                Volver
              </Button>
            </>
          )}
        </div>
      )}
    </>
  );
}
