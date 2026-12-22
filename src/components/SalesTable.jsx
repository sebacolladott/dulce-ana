import { request } from "@/lib/api";
import { CalendarDays, CircleCheck } from "lucide-react";
import { IconLabel } from "@/components/IconLabel";
import { can } from "@/lib/permissions";
import { uuid } from "@/lib/uuid";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  ReceiptText,
  ArrowUpRight,
  ArrowRight,
  X,
  RefreshCw,
} from "lucide-react";
import { Badge, Empty } from "@/components/shared";
import { currency, date, types } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function Sales({ sales, compact = false }) {
  const { data, go, setModal, shift, canOpenPage, run, refresh, notify } =
    useApp();
  const pending = data.sales.some((sale) => sale.status === "pending");
  return sales.length ? (
    <div className="overflow-x-auto">
      <Table className="whitespace-nowrap">
        <TableHeader>
          <TableRow>
            <TableHead className="px-4 py-3 text-xs text-muted-foreground">
              <IconLabel icon={ReceiptText}>Comprobante</IconLabel>
            </TableHead>
            <TableHead className="px-4 py-3 text-xs text-muted-foreground">
              Cliente
            </TableHead>
            {!compact && (
              <TableHead className="px-4 py-3 text-xs text-muted-foreground">
                <IconLabel icon={CalendarDays}>Fecha</IconLabel>
              </TableHead>
            )}
            <TableHead className="px-4 py-3 text-xs text-muted-foreground">
              <IconLabel icon={CircleCheck}>Estado</IconLabel>
            </TableHead>
            <TableHead className="px-4 py-3 text-xs text-muted-foreground text-right font-semibold tabular-nums">
              Importe
            </TableHead>
            <TableHead className="px-4 py-3 text-xs text-muted-foreground" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {sales.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                <strong className="font-semibold">
                  {s.status === "internal"
                    ? "Venta interna"
                    : s.status === "refunded"
                      ? "Devolución"
                      : s.status === "cancelled"
                        ? "Anulada"
                        : types[s.type]}
                </strong>
                <small className="text-xs">
                  {s.number
                    ? `${String(s.config.pos).padStart(5, "0")}-${String(s.number).padStart(8, "0")}`
                    : s.id.slice(0, 8)}
                  {s.environment === "homologation" ? " · Prueba" : ""}
                  {s.createdBy?.name && ` · ${s.createdBy.name}`}
                </small>
              </TableCell>
              <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                {s.customer.name}
              </TableCell>
              {!compact && (
                <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                  {date(s.createdAt)}
                </TableCell>
              )}
              <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                <Badge status={s.status} />
                {s.fiscalRequested && (
                  <small className="mt-1 block text-muted-foreground">
                    Pago acreditado · factura pendiente
                  </small>
                )}
                {!!s.mercadoPago?.adjustments?.length && !s.refundId && (
                  <small className="mt-1 block text-muted-foreground">
                    Reintegro parcial:{" "}
                    {currency(
                      s.mercadoPago.adjustments.reduce(
                        (sum, item) => sum + item.cents,
                        0,
                      ),
                    )}
                  </small>
                )}
                {s.mercadoPago && (
                  <small className="mt-1 block text-muted-foreground">
                    Mercado Pago{" "}
                    {s.mercadoPago.channel === "qr" ? "QR" : "Point"}
                  </small>
                )}
              </TableCell>
              <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground text-right font-semibold tabular-nums">
                {currency(s.total)}
              </TableCell>
              <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  {can(data, "admin") &&
                    s.status === "authorized" &&
                    [1, 6, 11].includes(s.type) &&
                    s.creditBalance &&
                    [
                      [
                        "credit",
                        "NC",
                        "Emitir nota de crédito",
                        s.creditBalance.some((line) => line.total > 0),
                      ],
                      ["debit", "ND", "Emitir nota de débito", true],
                    ]
                      .filter(([, , , available]) => available)
                      .map(([operation, label, title]) => (
                        <Button
                          key={operation}
                          className="h-8 px-2 text-xs text-primary"
                          aria-label={title}
                          title={
                            pending ? "Resolvé el comprobante pendiente" : title
                          }
                          disabled={pending}
                          onClick={() =>
                            setModal({
                              kind: "fiscal-note",
                              operation,
                              sale: s,
                              requestId: uuid(),
                            })
                          }
                          variant="ghost"
                        >
                          {label}
                        </Button>
                      ))}
                  <Button
                    className="size-8 shrink-0 p-1 text-muted-foreground"
                    aria-label="Ver comprobante"
                    onClick={() =>
                      setModal({
                        kind: "receipt",
                        sale: s,
                      })
                    }
                    variant="ghost"
                  >
                    <ArrowUpRight size={17} />
                  </Button>
                  {s.status === "pending" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setModal({ kind: "receipt", sale: s })}
                    >
                      Verificar en ARCA
                    </Button>
                  )}
                  {s.fiscalRequested && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        run(async () => {
                          const sale = await request(
                            `/sales/${s.id}/fiscalize`,
                            {},
                          );
                          await refresh();
                          if (sale.fiscalRequested)
                            notify(
                              sale.fiscalRequested.error ||
                                "La factura sigue pendiente.",
                              true,
                            );
                          else setModal({ kind: "receipt", sale });
                        })
                      }
                    >
                      Resolver factura
                    </Button>
                  )}
                  {can(data, "admin") &&
                    !s.fiscalRequested &&
                    s.status === "internal" &&
                    !s.refundId && (
                      <>
                        {!s.mercadoPago && s.shiftId === shift?.id && (
                          <Button
                            className="size-8 shrink-0 p-1 text-muted-foreground"
                            title="Anular venta"
                            onClick={() =>
                              setModal({
                                kind: "adjust-sale",
                                operation: "cancel",
                                sale: s,
                              })
                            }
                            variant="ghost"
                          >
                            <X size={15} />
                          </Button>
                        )}
                        <Button
                          className="size-8 shrink-0 p-1 text-muted-foreground"
                          title={
                            s.mercadoPago
                              ? "Reintegrar con Mercado Pago"
                              : "Devolver venta"
                          }
                          onClick={() =>
                            setModal({
                              kind: "adjust-sale",
                              operation: "refund",
                              sale: s,
                            })
                          }
                          variant="ghost"
                        >
                          <RefreshCw size={15} />
                        </Button>
                      </>
                    )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  ) : (
    <Empty
      icon={ReceiptText}
      title="Tus ventas, en un solo lugar"
      description="Cuando registres tu primera venta, aparecerá acá."
    >
      {canOpenPage("pos") && (
        <Button
          className="h-auto p-0 text-xs text-primary hover:text-primary/80"
          onClick={() => go("pos")}
          variant="ghost"
        >
          Ir al punto de venta <ArrowRight size={15} />
        </Button>
      )}
    </Empty>
  );
}
