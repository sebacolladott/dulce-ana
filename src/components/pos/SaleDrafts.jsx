import { FolderOpen, Pause, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/app/AppContext";

export default function SaleDrafts() {
  const {
    data,
    cart,
    busy,
    saleSubmission,
    draftStorageError,
    parkedSales,
    sharingDraft,
    claimingDraft,
    activeDraftId,
    claimSharedSale,
    parkSale,
    resumeSale,
    openCheckout,
  } = useApp();
  const shared = data.sharedDrafts ?? [];
  const locked = Boolean(saleSubmission || data.mercadoPago?.pending);
  return (
    <section
      aria-label="Ventas en espera"
      className="pan-panel px-4 py-2 space-y-2 col-span-full"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="pan-section-title flex items-center gap-2">
          <Pause size={17} aria-hidden="true" /> Ventas en espera
          <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {parkedSales.length + shared.length}
          </span>
        </h2>
        {saleSubmission && !data.mercadoPago?.pending ? (
          <Button onClick={() => openCheckout()} disabled={busy}>
            <RotateCcw aria-hidden="true" /> Recuperar cobro
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={busy || locked || claimingDraft || !cart.length}
            onClick={parkSale}
          >
            <Pause aria-hidden="true" />{" "}
            {sharingDraft ? "Completar envío" : "Dejar venta en espera"}
          </Button>
        )}
      </div>
      {parkedSales.length + shared.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Las ventas en espera se pueden retomar desde las cajas conectadas al
          mismo negocio.
        </p>
      )}
      {draftStorageError && (
        <p role="alert" className="text-sm text-destructive">
          No se pudo guardar el borrador en este equipo.
        </p>
      )}
      {claimingDraft && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => claimSharedSale(activeDraftId)}
        >
          Completar recuperación
        </Button>
      )}
      {shared.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border">
          {shared.map((draft) => (
            <li
              key={draft.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
            >
              <div>
                <p className="text-sm font-medium">
                  {data.customers.find(({ id }) => id === draft.customer)
                    ?.name || "Consumidor final"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {draft.cart.length} líneas · {draft.userName} ·{" "}
                  {draft.terminalName} ·{" "}
                  {new Date(draft.parkedAt).toLocaleString("es-AR")}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={
                  busy ||
                  locked ||
                  sharingDraft ||
                  (claimingDraft && activeDraftId !== draft.id)
                }
                onClick={() => claimSharedSale(draft.id)}
              >
                Retomar
              </Button>
            </li>
          ))}
        </ul>
      )}
      {parkedSales.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border">
          {parkedSales.map((sale) => {
            const customer = data.customers.find(
              ({ id }) => id === sale.customer,
            )?.name;
            return (
              <li
                key={sale.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">
                    {customer || "Consumidor final"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {sale.cart.length}{" "}
                    {sale.cart.length === 1 ? "línea" : "líneas"}
                    {sale.parkedAt &&
                      " · " + new Date(sale.parkedAt).toLocaleString("es-AR")}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || locked || sharingDraft || claimingDraft}
                  onClick={() => resumeSale(sale.id)}
                >
                  <FolderOpen aria-hidden="true" /> Retomar
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
