import { useEffect, useState } from "react";
import { ClipboardList, RefreshCw } from "lucide-react";
import { currency, date, day } from "@/lib/display";
import { request } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CashConsolidation({ version }) {
  const [selected, select] = useState(day);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    request(`/cash-report?date=${encodeURIComponent(selected)}`)
      .then((report) => {
        if (active) setResult({ selected, report });
      })
      .catch((error) => {
        if (active) setResult({ selected, error: error.message });
      });
    return () => {
      active = false;
    };
  }, [selected, reload, version]);
  const report = result?.selected === selected ? result.report : null;
  const error = result?.selected === selected && result.error;
  return (
    <section className="pan-panel pan-panel-body mb-5 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ClipboardList className="size-5" /> Cierre consolidado
        </h2>
        <div className="flex items-end gap-2">
          <label className="text-sm">
            Fecha del informe
            <Input
              type="date"
              value={selected}
              max={day()}
              onChange={(event) => select(event.target.value)}
            />
          </label>
          <Button
            variant="outline"
            onClick={() => setReload(reload + 1)}
            disabled={!selected}
          >
            <RefreshCw aria-hidden="true" /> Actualizar
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {selected && !report && !error && <p role="status">Cargando cajas…</p>}
      {report && (
        <>
          <dl className="grid grid-cols-2 gap-2 lg:grid-cols-5">
            {[
              ["Ventas del día", currency(report.sales)],
              ["Devoluciones del día", currency(report.refunds)],
              ["Retiros y gastos del día", currency(report.withdrawals)],
              ["Diferencia de cajas cerradas", currency(report.variance)],
              ["Cobros y comprobantes pendientes", report.pending],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border p-3">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-lg font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted-foreground">
            Las ventas y movimientos corresponden a la fecha elegida. El detalle
            de arqueo cubre el turno completo.
          </p>
          {report.shifts.map((shift) => (
            <details key={shift.id} className="rounded-lg border p-3">
              <summary className="cursor-pointer font-medium">
                {shift.name} · {date(shift.openedAt)} ·{" "}
                {shift.closedAt ? "Cerrada" : "Abierta"} ·{" "}
                {shift.entries.length} comprobantes · {shift.pending.length}{" "}
                pendientes
              </summary>
              <div className="mt-3 grid gap-3 xl:grid-cols-2">
                <div>
                  <h3 className="font-medium">Arqueo por medio de pago</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm [&_td]:p-2 [&_th]:p-2 [&_tr]:border-b">
                      <thead>
                        <tr>
                          <th>Medio</th>
                          <th>Esperado</th>
                          <th>Contado</th>
                          <th>Diferencia</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(shift.expected).map(
                          ([method, value]) => (
                            <tr key={method}>
                              <td>{method}</td>
                              <td>{currency(value)}</td>
                              <td>
                                {shift.counted[method] === undefined
                                  ? "—"
                                  : currency(shift.counted[method])}
                              </td>
                              <td>
                                {shift.counted[method] === undefined
                                  ? "—"
                                  : currency(shift.counted[method] - value)}
                              </td>
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="font-medium">Movimientos del día</h3>
                  {!shift.moves.length && (
                    <p className="text-sm text-muted-foreground">
                      Sin movimientos manuales.
                    </p>
                  )}
                  {shift.moves.map((move) => (
                    <p
                      key={move.id}
                      className="flex justify-between gap-2 text-sm"
                    >
                      <span>
                        {date(move.at)} · {move.type} · {move.reason}
                      </span>
                      <b>{currency(move.amount)}</b>
                    </p>
                  ))}
                  <h3 className="font-medium">Comprobantes y cobros del día</h3>
                  {!shift.entries.length && !shift.pending.length && (
                    <p className="text-sm text-muted-foreground">
                      Sin comprobantes para esta fecha.
                    </p>
                  )}
                  <ul className="max-h-64 divide-y overflow-y-auto text-sm">
                    {[...shift.pending, ...shift.entries].map((entry) => (
                      <li
                        key={entry.id}
                        className="flex justify-between gap-2 py-2"
                      >
                        <span>
                          {entry.number
                            ? `#${entry.number}`
                            : entry.id.slice(0, 8)}{" "}
                          · {entry.label} · {date(entry.createdAt)}
                        </span>
                        <b>{currency(entry.total)}</b>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </details>
          ))}
          {!report.shifts.length && (
            <p className="text-sm text-muted-foreground">
              Sin turnos para esta fecha.
            </p>
          )}
        </>
      )}
    </section>
  );
}
