import { useState } from "react";
import { Button } from "@/components/ui/button";
import SalesHistory from "@/components/SalesHistory";
import { useApp } from "@/app/AppContext";

export default function InvoicesView() {
  const { data, setModal } = useApp();
  const [view, setView] = useState("all");
  const pendingOnly = view === "pending";
  const refunds = data.sales.filter(
    (sale) =>
      sale.mercadoPago &&
      !sale.refundId &&
      !sale.parentId &&
      !sale.fiscalRequested &&
      sale.status === "internal",
  );
  const pending = data.sales.filter(
    (sale) => sale.status === "pending" || sale.fiscalRequested,
  );
  return (
    <section className="min-w-0 overflow-hidden pan-panel">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Button
          size="sm"
          aria-pressed={view === "all"}
          variant={view === "all" ? "default" : "outline"}
          onClick={() => setView("all")}
        >
          Todos los comprobantes
        </Button>
        <Button
          size="sm"
          aria-pressed={pendingOnly}
          variant={pendingOnly ? "default" : "outline"}
          onClick={() => setView("pending")}
        >
          Pendientes ·{" "}
          {pending.length + Number(Boolean(data.mercadoPago?.pending))}
        </Button>
        <Button
          size="sm"
          aria-pressed={view === "refunds"}
          variant={view === "refunds" ? "default" : "outline"}
          onClick={() => setView("refunds")}
        >
          Conciliar reintegros
        </Button>
      </div>
      {pendingOnly && data.mercadoPago?.pending && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="text-sm">
            Mercado Pago · cobro pendiente de esta terminal
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setModal({
                kind: "mercado-pago",
                order: data.mercadoPago.pending,
              })
            }
          >
            Consultar cobro
          </Button>
        </div>
      )}
      {view === "refunds" && (
        <p className="p-3 text-sm text-muted-foreground">
          Abrí Reintegrar con Mercado Pago en el comprobante y elegí Conciliar
          reintegros para consultar al proveedor.
        </p>
      )}
      <SalesHistory
        sales={
          pendingOnly ? pending : view === "refunds" ? refunds : data.sales
        }
      />
    </section>
  );
}
