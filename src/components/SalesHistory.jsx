import { CircleCheck, CreditCard } from "lucide-react";
import { useApp } from "@/app/AppContext";
import FilteredList from "@/components/FilteredList";
import Sales from "@/components/SalesTable";
import { labels, types } from "@/lib/display";
import { paymentMethods, salePayments } from "@/lib/payments";

const mercadoPagoLabels = {
  qr: "Mercado Pago QR",
  point: "Mercado Pago Point",
};
const mercadoPagoLabel = (sale) => mercadoPagoLabels[sale.mercadoPago?.channel];

export default function SalesHistory({ sales, compact = false }) {
  const { salesFilterState } = useApp();
  return (
    <FilteredList
      items={sales}
      filterState={salesFilterState}
      limit={compact ? 5 : undefined}
      search="Buscar comprobante, cliente o vendedor"
      fields={(sale) => [
        sale.id,
        sale.number,
        sale.number && sale.config?.pos != null
          ? `${String(sale.config.pos).padStart(5, "0")}-${String(sale.number).padStart(8, "0")}`
          : "",
        sale.customer?.name,
        sale.customer?.doc,
        sale.createdBy?.name,
        types[sale.type],
        labels[sale.status],
        mercadoPagoLabel(sale),
      ]}
      facets={[
        {
          icon: CircleCheck,
          label: "Todos los estados",
          get: (sale) => sale.status,
          options: Object.entries(labels),
        },
        {
          icon: CreditCard,
          label: "Todos los medios de pago",
          get: (sale) => [
            ...salePayments(sale).map(({ method }) => method),
            mercadoPagoLabel(sale),
          ],
          options: [...paymentMethods, ...Object.values(mercadoPagoLabels)].map(
            (method) => [method, method],
          ),
        },
      ]}
      dateField={(sale) => sale.date || sale.createdAt}
    >
      {(results) => <Sales sales={results} compact={compact} />}
    </FilteredList>
  );
}
