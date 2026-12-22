import { DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer, RefreshCw } from "lucide-react";
import { Ticket } from "@/components/tickets/Ticket";
import { request } from "@/lib/api";
import { useApp } from "@/app/AppContext";
export default function ReceiptDialog() {
  const { modal, data, busy, run, refresh, setModal, notify, print } = useApp();
  return (
    <>
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        Ticket de la operación
      </DialogTitle>
      <div className="flex min-h-0 justify-center overflow-y-auto rounded-lg bg-muted p-4">
        <Ticket sale={modal.sale} settings={modal.sale.ticket || data.ticket} />
      </div>
      {modal.sale.fiscalRequested && (
        <p role="status" className="rounded-lg border bg-muted p-3 text-sm">
          Pago acreditado · factura pendiente. Podés resolverla desde
          Comprobantes.
        </p>
      )}
      {modal.sale.error && (
        <p className="my-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs leading-relaxed text-destructive">
          {modal.sale.error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        {modal.sale.status === "pending" && (
          <Button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const sale = await request(
                  `/sales/${modal.sale.id}/reconcile`,
                  {},
                );
                await refresh();
                setModal({
                  kind: "receipt",
                  sale,
                });
                notify("Estado actualizado.");
              })
            }
            variant="outline"
          >
            <RefreshCw size={17} />
            Consultar ARCA
          </Button>
        )}
        <Button
          onClick={() =>
            print(modal.sale, modal.sale.ticket || data.ticket, false, {
              dialog: true,
            })
          }
          variant="outline"
        >
          PDF / otra impresora
        </Button>
        <Button
          disabled={
            !["internal", "authorized", "refunded", "cancelled"].includes(
              modal.sale.status,
            )
          }
          onClick={() => print(modal.sale, modal.sale.ticket || data.ticket)}
          data-primary-action
          variant="default"
        >
          <Printer size={17} />
          Imprimir ticket
        </Button>
      </div>
      <p className="mt-3 block text-[10px] leading-relaxed text-muted-foreground">
        Seleccioná tu impresora o Guardar como PDF. Podés volver a imprimir
        desde Comprobantes.
      </p>
    </>
  );
}
