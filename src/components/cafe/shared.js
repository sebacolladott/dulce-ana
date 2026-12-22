import { useApp } from "@/app/AppContext";
import { request } from "@/lib/api";
export const kindNames = {
  table: "Mesa",
  takeaway: "Para llevar",
  delivery: "Delivery",
};
export const stageNames = {
  draft: "Sin enviar",
  queued: "Pendiente",
  preparing: "Preparando",
  ready: "Listo",
  served: "Entregado",
  cancelled: "Cancelado",
};
export const statusNames = {
  merged: "Cuenta unida",
  open: "Abierto",
  paid: "Cobrado",
  cancelled: "Cancelado",
  payment_pending: "Pago pendiente",
};
export const orderLabel = (order, tables) =>
  order.kind === "table"
    ? tables.find((t) => t.id === order.tableId)?.name || "Mesa"
    : kindNames[order.kind];
export function useCafeAction() {
  const { run, refresh, notify } = useApp();
  return async (path, body, after) =>
    run(async () => {
      try {
        const value = await request(path, body);
        await refresh();
        after?.(value);
      } catch (e) {
        await refresh();
        throw e;
      }
    });
}
export const panel =
  "space-y-4 pan-panel pan-panel-body";
