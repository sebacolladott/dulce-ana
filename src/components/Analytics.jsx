import { useState, useMemo } from "react";
import { currency, day } from "@/lib/display";
import { summarizeSales } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { ChartColumn, Clock, ShoppingBasket, Wallet } from "lucide-react";
import { IconLabel } from "@/components/IconLabel";

const short = (date) => date.slice(5).split("-").reverse().join("/");
const range = (rows) => short(rows[0].date) + " – " + short(rows.at(-1).date);
function delta(value, base) {
  if (base <= 0) return base === value ? "Sin cambios" : "Sin base positiva";
  const change = (value - base) / base;
  return (
    change.toLocaleString("es-AR", {
      style: "percent",
      signDisplay: "exceptZero",
      maximumFractionDigits: 1,
    }) + " vs. período anterior"
  );
}

function Ranking({ rows, title, icon, total }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="pan-panel pan-panel-body min-w-0 space-y-4">
      <h3 className="pan-section-title">
        <IconLabel icon={icon}>{title}</IconLabel>
      </h3>
      {!rows.length && (
        <p className="text-sm text-muted-foreground">
          Sin ventas en este período.
        </p>
      )}
      <div className="max-h-80 space-y-3 overflow-auto">
        {rows.slice(0, expanded ? undefined : 5).map(([name, value]) => (
          <div key={name}>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs">
              <span className="break-all">{name}</span>
              <span className="tabular-nums">
                <b>{currency(value)}</b> ·{" "}
                {((100 * value) / total).toLocaleString("es-AR", {
                  maximumFractionDigits: 1,
                })}
                %
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: (100 * value) / total + "%" }}
              />
            </div>
          </div>
        ))}
      </div>
      {rows.length > 5 && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Ver menos" : "Ver todos (" + rows.length + ")"}
        </Button>
      )}
    </section>
  );
}

export default function Analytics({ sales }) {
  const [length, setLength] = useState(7);
  const [metric, setMetric] = useState("net");
  const [focus, setFocus] = useState(null);
  const end = day();
  const { days, previous, current, prior, peak, products, payments } = useMemo(
    () => summarizeSales(sales, end, length),
    [sales, end, length],
  );
  const values = [...days, ...previous].map((d) => d[metric]);
  const max = Math.max(0, ...values),
    min = Math.min(0, ...values),
    span = max - min || 1;
  const format = (value) =>
    metric === "net" ? currency(value) : value + " tickets";
  const index = focus ?? length - 1;
  return (
    <div className="mb-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {[7, 14, 30].map((n) => (
            <Button
              key={n}
              size="sm"
              aria-pressed={length === n}
              variant={length === n ? "default" : "outline"}
              onClick={() => {
                setLength(n);
                setFocus(null);
              }}
            >
              {n} días
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {range(days)} frente a {range(previous)} · Hoy en curso
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Object.entries({
          net: "Ventas netas",
          count: "Tickets de venta",
          average: "Ticket promedio",
          refunds: "Devoluciones y créditos",
        }).map(([key, label]) => (
          <article className="pan-panel pan-panel-body space-y-2" key={key}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-xl font-bold tabular-nums">
              {key === "count" ? current[key] : currency(current[key])}
            </p>
            <p className="text-xs text-muted-foreground">
              {delta(current[key], prior[key])}
            </p>
          </article>
        ))}
      </div>
      <section className="pan-panel pan-panel-body space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="pan-section-title">
            <IconLabel icon={ChartColumn}>Evolución diaria</IconLabel>
          </h3>
          <div className="flex gap-1">
            {["net", "count"].map((key) => (
              <Button
                key={key}
                size="sm"
                variant={metric === key ? "secondary" : "ghost"}
                aria-pressed={metric === key}
                onClick={() => setMetric(key)}
              >
                {key === "net" ? "Ventas netas" : "Tickets"}
              </Button>
            ))}
          </div>
        </div>
        <div
          className="flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums"
          aria-live="polite"
        >
          <span>
            <i className="inline-block size-2 rounded-sm bg-primary" />{" "}
            {short(days[index].date)} · <b>{format(days[index][metric])}</b>
          </span>
          <span>
            <i className="inline-block size-2 rounded-sm bg-primary/30" />{" "}
            {short(previous[index].date)} · {format(previous[index][metric])}
          </span>
        </div>
        <div className="overflow-x-auto">
          <div className="flex gap-1" style={{ minWidth: length * 23 }}>
            {days.map((d, i) => (
              <button
                type="button"
                key={d.date}
                aria-label={
                  short(d.date) +
                  " " +
                  format(d[metric]) +
                  " frente a " +
                  short(previous[i].date) +
                  " " +
                  format(previous[i][metric])
                }
                onFocus={() => setFocus(i)}
                onMouseEnter={() => setFocus(i)}
                onClick={() => setFocus(i)}
                className={
                  "flex-1 rounded-md px-px py-2 text-[10px] " +
                  (index === i
                    ? "bg-muted font-semibold"
                    : "text-muted-foreground")
                }
              >
                <span className="relative mx-auto mb-2 block h-36 max-w-14">
                  <span
                    className="absolute inset-x-0 border-t border-border"
                    style={{ bottom: (-min / span) * 100 + "%" }}
                  />
                  {[previous[i], d].map((row, j) => (
                    <span
                      key={j}
                      className={
                        "absolute w-[44%] rounded-sm " +
                        (j ? "right-0 bg-primary" : "left-0 bg-primary/30")
                      }
                      style={{
                        height: (Math.abs(row[metric]) / span) * 100 + "%",
                        bottom:
                          ((Math.min(0, row[metric]) - min) / span) * 100 + "%",
                      }}
                    />
                  ))}
                </span>
                {length > 14 ? d.date.slice(-2) : short(d.date)}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-3 border-t pt-3 text-xs">
          <span>
            Ventas {currency(current.gross)} + débitos{" "}
            {currency(current.debits)} − devoluciones y créditos{" "}
            {currency(current.refunds)}
          </span>
          <span className="flex items-center gap-1">
            <Clock size={14} />
            Hora pico{" "}
            {peak ? peak[0] + ":00 · " + peak[1] + " tickets" : "sin datos"}
          </span>
        </div>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Ranking
          title="Productos por importe vendido"
          icon={ShoppingBasket}
          rows={products}
          total={current.gross}
        />
        <Ranking
          title="Medios de pago"
          icon={Wallet}
          rows={payments}
          total={current.gross}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        El promedio, la hora pico y los rankings consideran tickets de venta con
        descuentos, antes de devoluciones y notas de ajuste. Importes en ARS.
      </p>
    </div>
  );
}
