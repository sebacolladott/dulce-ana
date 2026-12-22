import { IconLabel } from "@/components/IconLabel";
import { Bike, CreditCard, ShoppingBag } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import FilteredList from "@/components/FilteredList";
import { paymentAmount } from "@/lib/payments";
import { can } from "@/lib/permissions";
import { useState } from "react";
import {
  Coffee,
  UtensilsCrossed,
  ClipboardList,
  CalendarDays,
  BookOpen,
  ChartColumn,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { useApp } from "@/app/AppContext";
import { currency, day } from "@/lib/display";
import CafeTables from "@/components/cafe/CafeTables";
import CafeKitchen from "@/components/cafe/CafeKitchen";
import CafeMenu from "@/components/cafe/CafeMenu";
import CafeReservations from "@/components/cafe/CafeReservations";
import CafeOrderEditor from "@/components/cafe/CafeOrderEditor";
import NewOrderDialog from "@/components/cafe/NewOrderDialog";
import { panel, orderLabel, statusNames } from "@/components/cafe/shared";
const allSections = [
  ["tables", "Salón y mesas", Coffee],
  ["orders", "Pedidos", ClipboardList],
  ["kitchen", "Barra y cocina", UtensilsCrossed],
  ["menu", "Carta y adicionales", BookOpen],
  ["reservations", "Reservas", CalendarDays],
  ["report", "Resumen de cafetería", ChartColumn],
];
export default function CafeView() {
  const { data, setModal } = useApp();
  const sections = allSections.filter(([id]) =>
    id === "menu"
      ? can(data, "admin")
      : id === "report"
        ? can(data, "receipts")
        : true,
  );
  const [section, setSection] = useState("tables"),
    [selected, setSelected] = useState(null),
    [newOrder, setNewOrder] = useState(null),
    [filter, setFilter] = useState("active");
  const [reportDate, setReportDate] = useState("");
  if (!data.cafe)
    return (
      <section className={panel}>
        Reiniciá el servidor con esta versión para habilitar Cafetería.
      </section>
    );
  const cafe = data.cafe,
    order = cafe.orders.find((o) => o.id === selected),
    active = cafe.orders.filter((o) =>
      ["open", "payment_pending"].includes(o.status),
    );
  const saleIds = new Set(
    data.sales.filter((s) => s.cafeOrderId).map((s) => s.id),
  );
  const sales = data.sales.filter(
    (s) =>
      (s.cafeOrderId || saleIds.has(s.parentId)) &&
      s.date === (reportDate || day()) &&
      s.environment !== "homologation" &&
      ["internal", "authorized", "refunded"].includes(s.status),
  );
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[210px_minmax(0,1fr)]">
      <nav
        aria-label="Secciones de cafetería"
        className="pan-panel sticky top-20 hidden space-y-1 p-2 lg:block"
      >
        {sections.map(([id, label, Icon]) => (
          <Button
            key={id}
            variant="ghost"
            className="pan-section-nav-item justify-start"
            aria-current={section === id ? "page" : undefined}
            onClick={() => {
              setSelected(null);
              setSection(id);
            }}
          >
            <Icon className="size-4 shrink-0" />
            {label}
          </Button>
        ))}
      </nav>
      <div className="space-y-4 min-w-0">
        <div className="lg:hidden">
          <NativeSelect
            aria-label="Sección de cafetería"
            value={section}
            onChange={(e) => {
              setSelected(null);
              setSection(e.target.value);
            }}
          >
            {sections.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
        {!order && (
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setNewOrder({ kind: "takeaway" })}>
              <ShoppingBag aria-hidden="true" /> Nuevo para llevar
            </Button>
            <Button
              variant="outline"
              onClick={() => setNewOrder({ kind: "delivery" })}
            >
              <Bike aria-hidden="true" /> Nuevo delivery
            </Button>
            <span className="ml-auto text-sm text-muted-foreground">
              {active.length} pedidos abiertos ·{" "}
              {currency(active.reduce((n, o) => n + o.balance, 0))} sin cobrar
            </span>
          </div>
        )}
        {data.mercadoPago?.pending && (
          <div className="pan-panel pan-panel-body flex items-center justify-between gap-3">
            <p className="text-sm">
              Hay un cobro Mercado Pago pendiente en esta terminal.
            </p>
            <Button
              onClick={() =>
                setModal({
                  kind: "mercado-pago",
                  order: data.mercadoPago.pending,
                })
              }
            >
              Retomar cobro
            </Button>
          </div>
        )}
        {order ? (
          <CafeOrderEditor
            key={order.id}
            order={order}
            onBack={() => setSelected(null)}
          />
        ) : (
          <>
            {section === "tables" && (
              <CafeTables onOpen={setSelected} onNew={setNewOrder} />
            )}
            {section === "kitchen" && <CafeKitchen />}
            {section === "menu" && <CafeMenu />}
            {section === "reservations" && (
              <CafeReservations onNew={setNewOrder} />
            )}
            {section === "orders" && (
              <section className={panel}>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="pan-section-title">
                    <IconLabel icon={ClipboardList}>Pedidos</IconLabel>
                  </h2>
                  <div>
                    <NativeSelect
                      aria-label="Estado de pedidos"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="active">Abiertos y pendientes</option>
                      <option value="all">Todos</option>
                      <option value="paid">Cobrados</option>
                      <option value="merged">Cuentas unidas</option>
                      <option value="cancelled">Cancelados</option>
                    </NativeSelect>
                  </div>
                </div>
                <FilteredList
                  items={cafe.orders.filter(
                    (o) =>
                      filter === "all" ||
                      (filter === "active"
                        ? ["open", "payment_pending"].includes(o.status)
                        : o.status === filter),
                  )}
                  search="Buscar pedido, mesa o responsable"
                  fields={(o) => [
                    o.number,
                    "#" + o.number,
                    orderLabel(o, cafe.tables),
                    o.name,
                    o.waiter,
                  ]}
                  dateField={(o) => o.createdAt}
                >
                  {(results) => (
                    <div className="grid gap-3 xl:grid-cols-2">
                      {results.map((o) => (
                        <Button
                          key={o.id}
                          variant="outline"
                          className="h-auto items-start flex-col gap-2 whitespace-normal p-4 text-left"
                          onClick={() => setSelected(o.id)}
                        >
                          <strong>
                            #{o.number} · {orderLabel(o, cafe.tables)}
                          </strong>
                          <span>
                            {o.name} · {statusNames[o.status]}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {new Date(o.createdAt).toLocaleString("es-AR")} ·{" "}
                            {o.waiter || "Sin responsable"}
                          </span>
                          <span>{currency(o.balance)} pendiente</span>
                        </Button>
                      ))}
                    </div>
                  )}
                </FilteredList>
              </section>
            )}
            {section === "report" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="text-lg font-semibold">
                    Resumen de cafetería
                  </h2>
                  <DatePicker
                    label="Fecha de cobros"
                    value={reportDate || day()}
                    onValueChange={setReportDate}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    [
                      reportDate && reportDate !== day()
                        ? "Cobrado en la fecha"
                        : "Cobrado hoy",
                      currency(sales.reduce((n, s) => n + s.total, 0)),
                    ],
                    ["Pedidos abiertos", active.length],
                    [
                      "Sin cobrar",
                      currency(active.reduce((n, o) => n + o.balance, 0)),
                    ],
                  ].map(([title, value]) => (
                    <section key={title} className={panel}>
                      <h3 className="text-sm text-muted-foreground">{title}</h3>
                      <p className="text-2xl font-bold">{value}</p>
                    </section>
                  ))}
                </div>
                <section className={panel}>
                  <h3 className="pan-section-title">
                    <IconLabel icon={CreditCard}>
                      Cobros por medio de pago
                    </IconLabel>
                  </h3>
                  {["Efectivo", "Débito", "Crédito", "Transferencia"].map(
                    (method) => (
                      <div key={method} className="flex justify-between">
                        <span>{method}</span>
                        <strong>
                          {currency(
                            sales
                              .filter((s) => s.affectsCash !== false)
                              .reduce(
                                (n, s) => n + paymentAmount(s, method),
                                0,
                              ),
                          )}
                        </strong>
                      </div>
                    ),
                  )}
                  <p className="text-xs text-muted-foreground">
                    Incluye devoluciones de ventas de cafetería. Los pedidos
                    abiertos no son ingresos; las pruebas de ARCA tampoco.
                  </p>
                </section>
              </div>
            )}
          </>
        )}
        {newOrder && (
          <NewOrderDialog
            defaults={newOrder}
            onClose={() => setNewOrder(null)}
            onCreated={(o) => {
              setNewOrder(null);
              setSelected(o.id);
              setSection("orders");
            }}
          />
        )}
      </div>
    </div>
  );
}
