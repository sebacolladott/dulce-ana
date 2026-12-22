import CashConsolidation from "@/components/CashConsolidation";
import { can } from "@/lib/permissions";
import { IconLabel } from "@/components/IconLabel";
import { ArrowRight, History, LockKeyhole } from "lucide-react";
import CashMovements from "@/components/CashMovements";
import FilteredList from "@/components/FilteredList";
import { paymentAmount, paymentMethods } from "@/lib/payments";
import { request } from "@/lib/api";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Wallet, Plus, CreditCard, Banknote, Download } from "lucide-react";
import { Empty } from "@/components/shared";
import { currency, date } from "@/lib/display";
import { useApp } from "@/app/AppContext";
function exportClosure(shift) {
  const expected = shift.expectedByMethod ?? { Efectivo: shift.expected };
  const counted = shift.countedByMethod ?? { Efectivo: shift.counted };
  const amount = (value) =>
    value === undefined ? "" : (value / 100).toFixed(2).replace(".", ",");
  const rows = [
    ["Medio", "Esperado ARS", "Contado ARS", "Diferencia ARS"],
    ...Object.keys(expected).map((method) => [
      method,
      amount(expected[method]),
      amount(counted[method]),
      amount(
        counted[method] === undefined
          ? undefined
          : counted[method] - expected[method],
      ),
    ]),
  ];
  if (shift.mercadoPagoByChannel) {
    rows.push(
      [],
      ["Canal Mercado Pago", "Cobros ARS", "Reintegros ARS", "Neto ARS"],
    );
    for (const [channel, { gross, refunds, net }] of Object.entries(
      shift.mercadoPagoByChannel,
    )) {
      rows.push([
        channel === "qr" ? "QR dinámico" : "Point",
        amount(gross),
        amount(refunds),
        amount(net),
      ]);
    }
  }
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + rows.map((row) => row.join(";")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `pan-cierre-${shift.closedAt.slice(0, 10)}-${shift.id}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function CashView() {
  const {
    shift,
    terminalShifts,
    cash,
    current,
    setModal,
    busy,
    data,
    run,
    refresh,
    notify,
  } = useApp();
  const legacy =
    data.terminalId && data.terminalId !== "legacy"
      ? data.shifts.find(
          (entry) =>
            !entry.closedAt && (entry.terminalId ?? "legacy") === "legacy",
        )
      : null;
  const owned = new Set(terminalShifts.map((entry) => entry.id));
  const closed = data.shifts.filter(
    (entry) =>
      entry.closedAt &&
      (owned.has(entry.id) || (entry.terminalId ?? "legacy") === "legacy"),
  );
  const previousName = terminalShifts.find(
    (entry) => entry.terminalName,
  )?.terminalName;
  return (
    <>
      {can(data, "admin") && <CashConsolidation version={data} />}
      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <section className="min-w-0 overflow-hidden pan-panel p-6 [&>h2]:text-xl [&>p]:my-4 [&>p]:text-sm [&>p]:text-muted-foreground [&>form]:max-w-80 [&>span:first-child]:mb-4">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
            <Wallet size={25} />
          </span>
          <h2 className="font-heading text-xl font-bold tracking-tight">
            {shift
              ? shift.terminalName || "Caja de esta terminal"
              : "Abrí la caja de esta terminal"}
          </h2>
          <p>
            {shift
              ? `Abierta el ${date(shift.openedAt)}`
              : "Ingresá el efectivo inicial para comenzar a registrar ventas."}
          </p>
          {!shift && legacy && (
            <div className="mb-4 rounded-lg border border-border bg-muted/40 p-3">
              <p className="mb-2 text-sm">
                Hay una caja abierta de la versión anterior.
              </p>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await request("/shifts/claim", {
                      id: legacy.id,
                      terminalName: previousName,
                    });
                    await refresh();
                  })
                }
              >
                <ArrowRight aria-hidden="true" /> Continuar esa caja en esta
                terminal
              </Button>
            </div>
          )}
          {shift ? (
            <>
              <div className="text-4xl font-bold tracking-tight text-primary">
                {currency(cash)}
              </div>
              <span className="text-xs text-muted-foreground">
                Efectivo esperado
              </span>
              <div className="my-4 space-y-3 [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&>div]:text-sm [&_span]:text-muted-foreground">
                <div>
                  <span>Saldo inicial</span>
                  <b>{currency(shift.opening)}</b>
                </div>
                <div>
                  <span>Movimiento neto en efectivo</span>
                  <b>{currency(cash - shift.opening)}</b>
                </div>
                <div>
                  <span>Operaciones</span>
                  <b>{current.length}</b>
                </div>
              </div>
              <Button
                onClick={() =>
                  setModal({
                    kind: "close",
                    shiftId: shift.id,
                  })
                }
                data-primary-action
                variant="default"
              >
                <LockKeyhole aria-hidden="true" /> Cerrar caja
              </Button>
            </>
          ) : (
            <Button
              disabled={busy}
              data-primary-action
              onClick={() => setModal({ kind: "open-cash" })}
            >
              <Plus size={17} />
              Abrir caja
            </Button>
          )}
        </section>
        <section className="min-w-0 overflow-hidden pan-panel">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 [&_p]:mt-1 [&_p]:text-xs [&_p]:text-muted-foreground">
            <h3 className="pan-section-title">
              <IconLabel icon={CreditCard}>
                Importe esperado por medio
              </IconLabel>
            </h3>
          </div>
          {paymentMethods.map((p, i) => (
            <div
              className="flex items-center gap-3 border-t border-border p-4 [&_strong]:text-sm [&_small]:mt-1 [&_small]:block [&_small]:text-xs [&_small]:text-muted-foreground [&>b]:ml-auto"
              key={p}
            >
              <span
                className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${i === 0 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300"}`}
              >
                {i === 0 ? <Banknote size={20} /> : <CreditCard size={20} />}
              </span>
              <div>
                <strong className="font-semibold">{p}</strong>
                <small className="text-xs">
                  {current.filter((s) => paymentAmount(s, p) !== 0).length}{" "}
                  comprobantes de venta
                </small>
              </div>
              <b>
                {currency(
                  data.cashSummary?.expected?.[p] ??
                    current.reduce((a, s) => a + paymentAmount(s, p), 0),
                )}
              </b>
            </div>
          ))}
          {data.cashSummary?.mercadoPago &&
            (data.mercadoPago?.qr ||
              data.mercadoPago?.point ||
              Object.values(data.cashSummary.mercadoPago).some(
                ({ gross, refunds }) => gross || refunds,
              )) && (
              <div className="space-y-2 border-t p-4">
                <h4 className="font-semibold">Detalle Mercado Pago</h4>
                <p className="text-xs text-muted-foreground">
                  Estos importes ya están incluidos en Transferencia, Débito o
                  Crédito.
                </p>
                {Object.entries(data.cashSummary.mercadoPago).map(
                  ([channel, { gross, refunds, net }]) => (
                    <div
                      key={channel}
                      className="flex flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <span>{channel === "qr" ? "QR dinámico" : "Point"}</span>
                      <span>
                        Cobros {currency(gross)} · Reintegros{" "}
                        {currency(refunds)} · Neto{" "}
                        <strong>{currency(net)}</strong>
                      </span>
                    </div>
                  ),
                )}
              </div>
            )}
          <p className="bg-muted/40 p-4 text-xs text-muted-foreground">
            Incluye el saldo inicial en efectivo, movimientos y pagos de
            cuentas. Excluye homologación.
          </p>
        </section>
      </div>
      <CashMovements />
      <section className="min-w-0 overflow-hidden pan-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 [&_p]:mt-1 [&_p]:text-xs [&_p]:text-muted-foreground">
          <h3 className="pan-section-title">
            <IconLabel icon={History}>Cierres de esta terminal</IconLabel>
          </h3>
        </div>
        <FilteredList
          items={closed}
          search="Buscar terminal"
          fields={(shift) => [shift.terminalName ?? "Caja anterior"]}
          dateField={(shift) => shift.closedAt}
        >
          {(results) =>
            results.length ? (
              <div className="overflow-x-auto">
                <Table className="whitespace-nowrap">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4 py-3 text-xs text-muted-foreground">
                        Caja y cierre
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs text-muted-foreground">
                        Efectivo esperado
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs text-muted-foreground">
                        Efectivo contado
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs text-muted-foreground">
                        Diferencia en efectivo
                      </TableHead>
                      <TableHead className="px-4 py-3 text-xs">
                        Informe
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {results.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                          {s.terminalName ?? "Caja anterior"}
                          <small>{date(s.closedAt)}</small>
                        </TableCell>
                        <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                          {currency(s.expected)}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                          {currency(s.counted)}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                          {currency(s.counted - s.expected)}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-xs">
                          <Button
                            variant="outline"
                            onClick={() => {
                              exportClosure(s);
                              notify("Descarga del cierre iniciada.");
                            }}
                          >
                            <Download /> CSV
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <Empty
                icon={Wallet}
                title="Todavía no hay cierres"
                description="Al finalizar tu jornada, guardá el arqueo de caja."
              />
            )
          }
        </FilteredList>
      </section>
    </>
  );
}
