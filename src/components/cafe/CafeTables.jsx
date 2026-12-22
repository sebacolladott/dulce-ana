import { useEffect, useRef, useState } from "react";
import {
  CalendarClock,
  CircleCheck,
  Clock3,
  LayoutGrid,
  Pencil,
  Plus,
  ReceiptText,
  Settings2,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Empty, Field } from "@/components/shared";
import { useApp } from "@/app/AppContext";
import { can } from "@/lib/permissions";
import { currency, day } from "@/lib/display";
import { matchesSearch } from "@/lib/filters";
import { cn } from "@/lib/utils";
import { uuid } from "@/lib/uuid";
import { useCafeAction } from "./shared";

const collator = new Intl.Collator("es-AR", {
  numeric: true,
  sensitivity: "base",
});

function gridRows(rows, positioned) {
  if (!positioned) return rows;
  const slots = new Map();
  const remaining = [];
  for (const row of rows) {
    const slot = row.table.gridSlot;
    if (slot && !slots.has(slot)) slots.set(slot, row);
    else remaining.push(row);
  }
  let i = 1;
  for (const row of remaining) {
    while (slots.has(i)) i++;
    slots.set(i++, row);
  }
  return Array.from({ length: Math.max(0, ...slots.keys()) }, (_, index) =>
    slots.get(index + 1),
  );
}

const states = {
  free: {
    label: "Libre",
    icon: CircleCheck,
    card: "border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20",
    tone: "text-emerald-800 dark:text-emerald-300",
  },
  busy: {
    label: "Ocupada",
    icon: ReceiptText,
    card: "border-amber-500/40 bg-amber-500/12 hover:bg-amber-500/20",
    tone: "text-amber-900 dark:text-amber-300",
  },
  payment: {
    label: "Pago pendiente",
    icon: Clock3,
    card: "border-sky-500/40 bg-sky-500/12 hover:bg-sky-500/20",
    tone: "text-sky-900 dark:text-sky-300",
  },
  inactive: {
    label: "Desactivada",
    icon: LayoutGrid,
    card: "border-border bg-muted",
    tone: "text-muted-foreground",
  },
};

function TableTile({
  table,
  order,
  status,
  reservation,
  manage,
  busy,
  onOpen,
  onEdit,
  onToggle,
}) {
  const { label, icon: Icon, card, tone } = states[status];
  return (
    <article
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-xl border",
        card,
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        disabled={status === "inactive" || busy}
        className="relative flex min-h-32 flex-1 flex-col items-start gap-2 p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default"
      >
        <span
          className={cn(
            "flex items-center gap-1.5 text-xs font-semibold",
            tone,
          )}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden="true" /> {label}
        </span>
        <span className="max-w-full break-words font-heading text-xl font-bold leading-tight tracking-tight">
          {table.name}
        </span>
        <span className="mt-auto flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {order ? (
            <>
              <span className="font-semibold text-foreground">
                {currency(order.balance)}
              </span>
              <span>#{order.number}</span>
            </>
          ) : (
            <>
              <UsersRound className="size-3.5 shrink-0" aria-hidden="true" />{" "}
              {table.seats} lugares
            </>
          )}
        </span>
        {order && (
          <span className="text-xs text-muted-foreground">
            {Math.max(
              0,
              Math.floor((Date.now() - Date.parse(order.createdAt)) / 60000),
            )}{" "}
            min abierta
          </span>
        )}
        {!!order?.lines?.some(({ stage }) => stage === "ready") && (
          <span
            className="rounded-md bg-emerald-600/15 px-2 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300"
            role="status"
          >
            {order.lines.filter(({ stage }) => stage === "ready").length} para
            entregar
          </span>
        )}
        {order?.waiter && (
          <span className="max-w-full truncate text-xs text-muted-foreground">
            {order.waiter}
          </span>
        )}
        {reservation && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
            Reserva{" "}
            {new Date(reservation.at).toLocaleTimeString("es-AR", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "America/Argentina/Buenos_Aires",
            })}
          </span>
        )}
      </button>
      {manage && (
        <div className="flex flex-wrap gap-1 border-t border-border p-2">
          <Button variant="ghost" size="sm" disabled={busy} onClick={onEdit}>
            <Pencil aria-hidden="true" /> Editar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy || Boolean(order)}
            onClick={onToggle}
          >
            {table.active === false ? "Habilitar" : "Desactivar"}
          </Button>
        </div>
      )}
    </article>
  );
}

export default function CafeTables({ onOpen, onNew }) {
  const { data, busy, notify } = useApp();
  const seenReady = useRef(null);
  useEffect(() => {
    const orders = data.cafe.orders.filter(
      (order) => order.kind === "table" && order.status !== "cancelled",
    );
    const ready = new Set(
      orders.flatMap((order) =>
        order.lines
          .filter((line) => line.stage === "ready")
          .map((line) => line.id),
      ),
    );
    if (seenReady.current) {
      for (const order of orders) {
        const amount = order.lines.filter(
          (line) => line.stage === "ready" && !seenReady.current.has(line.id),
        ).length;
        if (amount) {
          const table = data.cafe.tables.find(
            (item) => item.id === order.tableId,
          );
          notify(
            `${table?.name || `Pedido #${order.number}`}: ${amount} para entregar${order.waiter ? ` · ${order.waiter}` : ""}.`,
          );
        }
      }
    }
    seenReady.current = ready;
  }, [data.cafe.orders, data.cafe.tables, notify]);
  const act = useCafeAction();
  const [manage, setManage] = useState(false);
  const [editing, setEditing] = useState(null);
  const [area, setArea] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const formRef = useRef(null);

  const { tables, orders, floor, reservations } = data.cafe;
  const activeOrders = new Map(
    orders
      .filter(
        (o) => o.tableId && ["open", "payment_pending"].includes(o.status),
      )
      .map((order) => [order.tableId, order]),
  );
  const legacyRooms = new Map(
    (floor?.elements ?? [])
      .filter((element) => element.kind === "table" && element.room)
      .map((element) => [element.tableId, element.room]),
  );
  const today = day();
  const nextReservations = new Map();
  for (const reservation of reservations ?? []) {
    if (
      !reservation.tableId ||
      reservation.status !== "reserved" ||
      day(new Date(reservation.at)) !== today
    )
      continue;
    const current = nextReservations.get(reservation.tableId);
    if (!current || Date.parse(reservation.at) < Date.parse(current.at)) {
      nextReservations.set(reservation.tableId, reservation);
    }
  }
  const rows = tables
    .filter((table) => manage || table.active !== false)
    .map((table) => {
      const order = activeOrders.get(table.id);
      const sector = legacyRooms.get(table.id) || table.area || "Salón";
      const status =
        table.active === false
          ? "inactive"
          : order?.status === "payment_pending"
            ? "payment"
            : order
              ? "busy"
              : "free";
      return {
        table,
        sector,
        status,
        order,
        reservation: nextReservations.get(table.id),
      };
    })
    .sort((a, b) => collator.compare(a.table.name, b.table.name));
  const areas = [...new Set(rows.map(({ sector }) => sector))].sort(
    collator.compare,
  );
  const currentArea = areas.includes(area) ? area : null;
  const inArea = rows.filter(
    ({ sector }) => !currentArea || sector === currentArea,
  );
  const counts = inArea.reduce(
    (result, { status }) => ({ ...result, [status]: result[status] + 1 }),
    {
      free: 0,
      busy: 0,
      payment: 0,
      inactive: 0,
    },
  );
  const visible = inArea.filter(
    ({ status, sector, table }) =>
      (filter === "all" || status === filter) &&
      matchesSearch(search, table.name, sector),
  );
  const groups = new Map();
  for (const row of visible) {
    if (!groups.has(row.sector)) groups.set(row.sector, []);
    groups.get(row.sector).push(row);
  }

  function saveTable(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    act(
      "/cafe/tables",
      {
        ...values,
        id: editing?.id || uuid(),
        seats: Number(values.seats),
        active: editing?.active !== false,
      },
      (table) => {
        setArea(table.area);
        setFilter("all");
        setSearch("");
        form.reset();
        setEditing(null);
      },
    );
  }

  return (
    <section
      className="pan-panel min-w-0 space-y-4 p-4 md:p-5"
      aria-labelledby="cafe-tables-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="cafe-tables-heading"
          className="pan-section-title flex items-center gap-2"
        >
          <LayoutGrid className="size-5 text-primary" aria-hidden="true" />{" "}
          Salón y mesas
        </h2>
        {can(data, "admin") && (
          <Button
            variant="outline"
            aria-expanded={manage}
            onClick={() => {
              setManage(!manage);
              setEditing(null);
              if (filter === "inactive") setFilter("all");
            }}
          >
            <Settings2 aria-hidden="true" />{" "}
            {manage ? "Cerrar administración" : "Administrar mesas"}
          </Button>
        )}
      </div>
      {manage && (
        <form
          ref={formRef}
          key={editing?.id || "new"}
          onSubmit={saveTable}
          className="space-y-3 rounded-xl border bg-muted/30 p-4"
        >
          <h3 className="pan-section-title">
            {editing ? `Editar ${editing.name}` : "Nueva mesa"}
          </h3>
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_7rem_7rem]">
            <Field label="Nombre" className="min-w-0">
              <Input
                name="name"
                defaultValue={editing?.name ?? ""}
                placeholder="Mesa 1"
                maxLength={50}
                required
              />
            </Field>
            <Field label="Sector" className="min-w-0">
              <Input
                name="area"
                defaultValue={editing?.area ?? currentArea ?? ""}
                list="cafe-table-areas"
                placeholder="Salón"
                maxLength={50}
              />
              <datalist id="cafe-table-areas">
                {areas.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </Field>
            <Field
              label="Casilla"
              description="Opcional · 1 a 120"
              className="min-w-0"
            >
              <Input
                name="gridSlot"
                type="number"
                min="1"
                max="120"
                defaultValue={editing?.gridSlot ?? ""}
              />
            </Field>
            <Field label="Lugares" className="min-w-0">
              <Input
                name="seats"
                type="number"
                min="1"
                max="100"
                defaultValue={editing?.seats ?? 2}
                required
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              <Plus aria-hidden="true" />{" "}
              {editing ? "Guardar mesa" : "Agregar mesa"}
            </Button>
            {editing && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditing(null)}
              >
                Nueva mesa
              </Button>
            )}
          </div>
        </form>
      )}
      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
            <div
              role="group"
              aria-label="Sectores"
              className="flex flex-wrap gap-1.5"
            >
              {[null, ...areas].map((sector) => (
                <Button
                  key={sector ?? "all-sectors"}
                  type="button"
                  size="sm"
                  aria-pressed={currentArea === sector}
                  variant={currentArea === sector ? "default" : "outline"}
                  onClick={() => setArea(sector)}
                >
                  {sector ?? "Todos los sectores"}
                </Button>
              ))}
            </div>
            <SearchInput
              className="w-full sm:w-56"
              aria-label="Buscar mesa"
              placeholder="Buscar mesa o sector…"
              value={search}
              onValueChange={setSearch}
            />
          </div>
          <div
            role="group"
            aria-label="Estado de mesa"
            className="flex flex-wrap gap-1.5"
          >
            <Button
              aria-pressed={filter === "all"}
              type="button"
              variant={filter === "all" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setFilter("all")}
            >
              Todas{" "}
              <span className="text-xs tabular-nums">{inArea.length}</span>
            </Button>
            {Object.entries(states)
              .filter(([id]) => id !== "inactive" || manage)
              .map(([id, { label, icon: Icon, tone }]) => (
                <Button
                  key={id}
                  aria-pressed={filter === id}
                  type="button"
                  variant={filter === id ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setFilter(id)}
                >
                  <Icon className={tone} aria-hidden="true" /> {label}{" "}
                  <span className="text-xs tabular-nums">{counts[id]}</span>
                </Button>
              ))}
          </div>
        </>
      )}
      {!visible.length ? (
        <Empty
          icon={LayoutGrid}
          title={
            rows.length ? "No se encontraron mesas" : "Todavía no hay mesas"
          }
          description={
            rows.length
              ? "Probá con otro sector, estado o nombre."
              : "Las mesas activas aparecen en este tablero."
          }
        >
          {!rows.length && can(data, "admin") && !manage && (
            <Button onClick={() => setManage(true)}>
              <Plus aria-hidden="true" /> Crear mesa
            </Button>
          )}
        </Empty>
      ) : (
        <div className="space-y-5">
          {areas
            .filter((sector) => groups.has(sector))
            .map((sector) => (
              <section key={sector} className="space-y-2">
                {!currentArea && (
                  <h3 className="text-sm font-semibold">{sector}</h3>
                )}
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9rem),1fr))] gap-2.5">
                  {gridRows(
                    groups.get(sector),
                    filter === "all" && !search.trim(),
                  ).map((row, index) => {
                    if (!row)
                      return (
                        <div
                          key={`gap-${index}`}
                          aria-hidden="true"
                          className="min-h-32 rounded-xl border border-dashed border-border/40"
                        />
                      );
                    const { table, order, status, reservation } = row;
                    return (
                      <TableTile
                        key={table.id}
                        table={table}
                        order={order}
                        status={status}
                        reservation={reservation}
                        manage={manage}
                        busy={busy}
                        onOpen={() =>
                          order
                            ? onOpen(order.id)
                            : onNew({ kind: "table", tableId: table.id })
                        }
                        onEdit={() => {
                          setEditing({ ...table, area: sector });
                          requestAnimationFrame(() =>
                            formRef.current?.scrollIntoView({
                              block: "nearest",
                              behavior: "smooth",
                            }),
                          );
                        }}
                        onToggle={() =>
                          act("/cafe/tables", {
                            ...table,
                            area: sector,
                            active: table.active === false,
                          })
                        }
                      />
                    );
                  })}
                </div>
              </section>
            ))}
        </div>
      )}
    </section>
  );
}
