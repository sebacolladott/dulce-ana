import { useState } from "react";
import { CalendarDays, RefreshCw } from "lucide-react";
import { IconLabel } from "@/components/IconLabel";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { currency, date, day } from "@/lib/display";
import { paymentAmount } from "@/lib/payments";
import { useApp } from "@/app/AppContext";

const labels = {
  pending: "Pendiente",
  preparing: "En preparación",
  ready: "Listo",
  delivered: "Entregado",
  cancelled: "Cancelado",
};
const cents = (v) => Math.round(Number(v) * 100);
const active = (o) => o.status !== "delivered" && o.status !== "cancelled";
const balance = (o) => o.total - o.deposit;

function Order({ order: o, orders, submit, today }) {
  const { shift, busy, data } = useApp();
  const [action, setAction] = useState("");
  const closing = action === "delivered" || action === "cancelled";
  const sales =
    action === "delivered" && shift
      ? data.sales.filter(
          (s) =>
            s.shiftId === shift.id &&
            s.createdAt >= o.at &&
            s.total === o.total &&
            s.environment !== "homologation" &&
            ["internal", "authorized"].includes(s.status) &&
            !s.refundId &&
            !s.parentId &&
            !s.cafeOrderId &&
            s.affectsCash !== false &&
            paymentAmount(s, "Efectivo") >= o.deposit &&
            !orders.some((other) => other.saleId === s.id) &&
            !data.sales.some(
              (n) =>
                n.parentId === s.id &&
                n.kind === "credit" &&
                n.status !== "rejected",
            ),
        )
      : [];
  const due = o.due.slice(0, 10);
  const late = active(o) && due < today;
  const next = { pending: "preparing", preparing: "ready", ready: "delivered" }[
    o.status
  ];
  return (
    <article className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <strong>{o.customer}</strong>{" "}
          <span className="text-xs text-muted-foreground">
            {o.contact} · #{o.id.slice(-6)}
          </span>
        </div>
        <span className="rounded-md bg-secondary px-2 py-1 text-xs">
          {labels[o.status]}
        </span>
      </div>
      <p className={late ? "text-destructive font-semibold" : "font-semibold"}>
        {late ? "Atrasado · " : due === today ? "Hoy · " : ""}
        {due.split("-").reverse().join("/")} · {o.due.slice(11)} h
      </p>
      <p className="whitespace-pre-wrap break-words">{o.detail}</p>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <span>Total {currency(o.total)}</span>
        <span>Seña {currency(o.deposit)}</span>
        {active(o) ? (
          <strong>Saldo {currency(balance(o))}</strong>
        ) : (
          <span>
            {o.status === "delivered"
              ? "Venta #" + o.saleId.slice(-6)
              : o.deposit
                ? "Seña devuelta"
                : "Sin seña"}{" "}
            · {date(o.updatedAt)}
          </span>
        )}
      </div>
      {active(o) && !action && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => setAction(next)}>
            {
              {
                pending: "Iniciar preparación",
                preparing: "Marcar listo",
                ready: "Entregar",
              }[o.status]
            }
          </Button>
          {!o.deposit && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy || !shift}
              onClick={() => setAction("deposit")}
            >
              Registrar seña
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => setAction("cancelled")}
          >
            Cancelar pedido
          </Button>
        </div>
      )}
      {action && (
        <form
          className="space-y-3 rounded-lg bg-muted/50 p-3 text-sm"
          onSubmit={(e) => {
            const v = Object.fromEntries(new FormData(e.currentTarget));
            submit(
              e,
              "orders",
              {
                id: o.id,
                version: o.version,
                action,
                shiftId: shift?.id,
                deposit: cents(v.deposit || 0),
                saleId: v.saleId,
                confirmDeposit: v.confirm === "on",
              },
              false,
              () => setAction(""),
            );
          }}
        >
          {action === "deposit" ? (
            <Field label="Seña recibida en efectivo ($)">
              <Input
                required
                type="number"
                min=".01"
                max={o.total / 100}
                step=".01"
                name="deposit"
              />
            </Field>
          ) : (
            <strong>Pasar a {labels[action].toLowerCase()}</strong>
          )}
          {action === "delivered" && (
            <>
              <p>
                Antes de cerrar el turno, registrá en el punto de venta el total
                de {currency(o.total)} con la seña incluida en efectivo. Cobrá
                solo {currency(balance(o))} al entregar. Si ya registraste la
                venta, elegila sin volver a cobrar.
              </p>
              <Field label="Venta del turno actual">
                <NativeSelect name="saleId" required defaultValue="">
                  <option value="">Elegí la venta</option>
                  {sales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {date(s.createdAt)} · #{s.id.slice(-6)} ·{" "}
                      {s.customer?.name} ·{" "}
                      {s.lines.map((l) => l.name).join(", ")}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              {!sales.length && (
                <p role="status">
                  No hay ventas compatibles en esta caja. Actualizá la agenda
                  después de vender.
                </p>
              )}
            </>
          )}
          {closing && o.deposit > 0 && (
            <label className="flex items-center gap-2">
              <input required type="checkbox" name="confirm" />
              {action === "cancelled"
                ? "Devolví en efectivo"
                : "Aplicar a la venta la seña de"}{" "}
              {currency(o.deposit)}
            </label>
          )}
          <div className="flex gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={
                busy ||
                (action === "delivered" && !sales.length) ||
                (!shift && (action === "deposit" || (closing && o.deposit > 0)))
              }
            >
              Confirmar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => setAction("")}
            >
              Volver
            </Button>
          </div>
        </form>
      )}
    </article>
  );
}

export default function Orders({ orders, submit, load }) {
  const { shift, busy, refresh, run } = useApp();
  const [filter, setFilter] = useState("active");
  const [search, setSearch] = useState("");
  const [due, setDue] = useState("");
  const [total, setTotal] = useState("");
  const [deposit, setDeposit] = useState("");
  const today = day();
  const pending = orders.filter(active);
  const visible = orders
    .filter(
      (o) =>
        (filter === "all" ||
          (filter === "active" ? active(o) : o.status === filter)) &&
        (!due || o.due.startsWith(due)) &&
        [o.customer, o.contact, o.detail, o.id].some((v) =>
          v.toLowerCase().includes(search.trim().toLowerCase()),
        ),
    )
    .sort((a, b) => a.due.localeCompare(b.due));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [
            "Entregas de hoy",
            pending.filter((o) => o.due.startsWith(today)).length,
          ],
          [
            "Días anteriores sin entregar",
            pending.filter((o) => o.due.slice(0, 10) < today).length,
          ],
          [
            "Saldo de pedidos abiertos",
            currency(pending.reduce((sum, o) => sum + balance(o), 0)),
          ],
        ].map(([label, value]) => (
          <div key={label} className="pan-panel pan-panel-body">
            <div className="text-xs text-muted-foreground">{label}</div>
            <strong className="text-xl">{value}</strong>
          </div>
        ))}
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
        <form
          className="pan-panel pan-panel-body space-y-3"
          onSubmit={(e) => {
            const v = Object.fromEntries(new FormData(e.currentTarget));
            submit(
              e,
              "orders",
              {
                ...v,
                action: "create",
                total: cents(total),
                deposit: shift ? cents(deposit) : 0,
                shiftId: shift?.id,
              },
              true,
              () => {
                setTotal("");
                setDeposit("");
                setSearch("");
                setDue("");
                setFilter("active");
              },
            );
          }}
        >
          <h3 className="pan-section-title">
            <IconLabel icon={CalendarDays}>Nuevo encargo</IconLabel>
          </h3>
          <Field label="Cliente">
            <Input required name="customer" maxLength={120} />
          </Field>
          <Field label="Teléfono o contacto">
            <Input name="contact" maxLength={80} />
          </Field>
          <Field label="Fecha y hora de entrega">
            <Input
              name="due"
              type="datetime-local"
              required
              min={today + "T00:00"}
            />
          </Field>
          <Field label="Detalle del pedido">
            <textarea
              className="w-full rounded-md border bg-background p-2 text-sm"
              name="detail"
              required
              maxLength={1000}
              rows={4}
              placeholder="Cantidad, sabor, decoración y dedicatoria…"
            />
          </Field>
          <Field label="Total ($)">
            <Input
              required
              type="number"
              min=".01"
              max="100000000"
              step=".01"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
            />
          </Field>
          <Field label="Seña en efectivo ($)">
            <Input
              type="number"
              min="0"
              step=".01"
              disabled={!shift}
              max={total || 0}
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
            />
          </Field>
          <p className="text-sm font-semibold">
            Saldo {currency(cents(total) - (shift ? cents(deposit) : 0))}
          </p>
          <p className="text-xs text-muted-foreground">
            {shift
              ? "La seña ingresa a la caja actual."
              : "Abrí la caja para recibir o devolver señas."}{" "}
            El pedido no reserva stock. La venta se registra en el punto de
            venta.
          </p>
          <Button type="submit" disabled={busy}>
            Guardar pedido
          </Button>
        </form>
        <section className="pan-panel pan-panel-body min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="pan-section-title">Agenda de entregas</h3>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => run(() => Promise.all([load(), refresh()]))}
            >
              <RefreshCw /> Actualizar
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Input
              aria-label="Buscar pedido"
              placeholder="Cliente, teléfono o detalle"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Input
              type="date"
              aria-label="Filtrar fecha de entrega"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
            <NativeSelect
              aria-label="Estado del pedido"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="active">Abiertos</option>
              <option value="all">Todos</option>
              {Object.entries(labels).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </div>
          {!visible.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No hay pedidos para estos filtros.
            </p>
          )}
          {visible.map((o) => (
            <Order
              key={o.id + "-" + o.version}
              order={o}
              orders={orders}
              submit={submit}
              today={today}
            />
          ))}
        </section>
      </div>
    </div>
  );
}
