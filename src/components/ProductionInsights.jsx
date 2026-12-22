import { useState, useMemo } from "react";
import { ClipboardList, ChartColumn } from "lucide-react";
import { IconLabel } from "@/components/IconLabel";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";

import { day, currency } from "@/lib/display";
import { planProduction, wasteReport, offsetDate } from "@/lib/production";
import { formatQuantity } from "@catalog";

const table =
  "w-full text-sm text-right tabular-nums [&_th]:p-2 [&_td]:p-2 [&_tr]:border-b [&_th:first-child]:text-left [&_td:first-child]:text-left";
export function Planner({ sales, recipes, products, onPrepare, busy }) {
  const [ahead, setAhead] = useState(0);
  const [weeks, setWeeks] = useState(4);
  const today = day(),
    target = offsetDate(today, ahead);
  const { rows, ingredients, days } = useMemo(
    () => planProduction({ sales, recipes, products, today, target, weeks }),
    [sales, recipes, products, today, target, weeks],
  );
  const shortages = ingredients.filter((i) => i.missing > 0);
  return (
    <section className="pan-panel pan-panel-body space-y-4 xl:col-span-2 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="pan-section-title">
          <IconLabel icon={ClipboardList}>Producción sugerida</IconLabel>
        </h3>
        <div className="flex flex-wrap gap-2 [&>div]:w-auto">
          <NativeSelect
            aria-label="Día de producción"
            value={ahead}
            onChange={(e) => setAhead(Number(e.target.value))}
          >
            {[0, 1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n === 0
                  ? "Hoy"
                  : n === 1
                    ? "Mañana"
                    : new Date(
                        offsetDate(today, n) + "T12:00:00Z",
                      ).toLocaleDateString("es-AR", {
                        weekday: "long",
                        day: "numeric",
                        month: "short",
                        timeZone: "UTC",
                      })}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Historial de ventas"
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
          >
            <option value={4}>4 semanas</option>
            <option value={8}>8 semanas</option>
          </NativeSelect>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Promedio del mismo día de la semana con ventas en el negocio · {days} de{" "}
        {weeks} fechas.{" "}
        {ahead === 0
          ? "Descontamos las ventas de hoy y el stock actual."
          : "Usamos el stock actual sin proyectar cambios antes de esa fecha."}{" "}
        Redondeamos a tandas completas.
      </p>
      {!rows.length ? (
        <p className="text-sm">
          Guardá una receta con control de stock para empezar.
        </p>
      ) : !days ? (
        <p className="text-sm">
          Todavía no hay ventas comparables para ese día.
        </p>
      ) : (
        <>
          <div className="overflow-auto max-h-80">
            <table className={table}>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Demanda</th>
                  {!ahead && <th>Vendido</th>}
                  <th>Stock</th>
                  <th>Tandas</th>
                  <th>A producir</th>
                  <th>Preparación</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ product: p, forecast, sold, batches, output }) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{formatQuantity(forecast, p.unit)}</td>
                    {!ahead && <td>{formatQuantity(sold, p.unit)}</td>}
                    <td>{formatQuantity(p.stock, p.unit)}</td>
                    <td className="font-semibold">{batches}</td>
                    <td>{formatQuantity(output, p.unit)}</td>
                    <td>
                      {!batches ? (
                        "—"
                      ) : batches > 1000 ? (
                        "Dividir en lotes"
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => onPrepare(p.id, batches)}
                        >
                          Preparar
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ingredients.length > 0 && (
            <details open={!!shortages.length}>
              <summary className="cursor-pointer text-sm font-semibold">
                Insumos para todas las tandas · {shortages.length} faltantes
              </summary>
              <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                {ingredients.map(({ id, product: p, amount, missing }) => (
                  <li className="rounded-lg border p-3" key={id}>
                    {p?.name ?? id} · {formatQuantity(amount, p?.unit)}{" "}
                    {missing > 0 && (
                      <strong className="block text-destructive">
                        Faltan {formatQuantity(missing, p?.unit)}
                      </strong>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="text-xs text-muted-foreground">
            Preparar completa el formulario. El stock cambia solo al registrar
            la tanda.
          </p>
        </>
      )}
    </section>
  );
}

export function WastePanel({ products, moves }) {
  const [days, setDays] = useState(30);
  const today = day();
  const report = useMemo(
    () => wasteReport(moves, products, today, days),
    [moves, products, today, days],
  );
  return (
    <section className="pan-panel pan-panel-body space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="pan-section-title">
          <IconLabel icon={ChartColumn}>Costo de las mermas</IconLabel>
        </h3>
        <div className="flex gap-1">
          {[7, 30, 90].map((n) => (
            <Button
              key={n}
              variant={days === n ? "default" : "outline"}
              size="sm"
              aria-pressed={days === n}
              onClick={() => setDays(n)}
            >
              {n} días
            </Button>
          ))}
        </div>
      </div>
      {!report.count ? (
        <p className="text-sm">Sin mermas registradas en este período.</p>
      ) : (
        <>
          <p className="text-sm">
            <strong className="text-xl">
              {report.count === report.unknown
                ? "Sin costo disponible"
                : currency(report.cost)}
            </strong>{" "}
            · {report.count} registros
          </p>
          {report.unknown > 0 && (
            <p className="text-sm text-destructive">
              Costo parcial. Registros sin costo excluidos del importe:{" "}
              {report.unknown}.
            </p>
          )}
          {report.estimated > 0 && (
            <p className="text-xs text-muted-foreground">
              Registros estimados con el costo actual por falta de costo
              histórico: {report.estimated}.
            </p>
          )}
          <div className="overflow-auto max-h-80">
            <table className={table}>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Descartado</th>
                  <th>Motivos</th>
                  <th>Costo conocido</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.key}>
                    <td>{r.name}</td>
                    <td>{formatQuantity(r.qty, r.unit)}</td>
                    <td>
                      {Array.from(r.reasons, ([reason, qty]) => (
                        <div key={reason}>
                          {reason} · {formatQuantity(qty, r.unit)}
                        </div>
                      ))}
                    </td>
                    <td>
                      {r.unknown && !r.cost ? "—" : currency(r.cost)}
                      {r.unknown > 0 && (
                        <small className="block">
                          Sin costo en {r.unknown} registros
                        </small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
