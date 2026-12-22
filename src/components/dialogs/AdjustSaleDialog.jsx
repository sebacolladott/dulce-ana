import { DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { currency } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function AdjustSaleDialog() {
  const { modal, busy, setModal, cancelSale, refundSale } = useApp();
  return (
    <>
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        {modal.sale.mercadoPago
          ? "Reintegrar con Mercado Pago"
          : modal.operation === "cancel"
            ? "Anular venta interna"
            : "Devolver venta interna"}
      </DialogTitle>
      <p className="my-3 rounded-lg border border-border bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">
        {modal.sale.mercadoPago
          ? "Podés conciliar reintegros ya realizados o solicitar un reintegro total. Los parciales se registran en caja. El reintegro total confirmado también repone el stock."
          : modal.operation === "cancel"
            ? "Se anulará el cobro interno y se repondrá el stock. Requiere la caja original abierta."
            : "Se registrará una devolución total en la caja abierta y se repondrá el stock."}{" "}
        Importe: {currency(modal.sale.total)}.
      </p>
      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <Button
          disabled={busy}
          onClick={() => setModal(null)}
          variant="outline"
        >
          Volver
        </Button>
        {modal.sale.mercadoPago && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => refundSale(modal.sale.id, true)}
          >
            Conciliar reintegros
          </Button>
        )}
        <Button
          disabled={busy}
          onClick={() =>
            modal.operation === "cancel"
              ? cancelSale(modal.sale.id)
              : refundSale(modal.sale.id)
          }
          data-primary-action
          variant="destructive"
        >
          {modal.sale.mercadoPago ? "Reintegrar total" : "Confirmar"}
        </Button>
      </div>
    </>
  );
}
