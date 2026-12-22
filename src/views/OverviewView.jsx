import { IconLabel } from "@/components/IconLabel";
import { History, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Package,
  ReceiptText,
  Wallet,
  ArrowUpRight,
  ArrowRight,
  Check,
  Banknote,
  ChevronRight,
} from "lucide-react";
import Analytics from "@/components/Analytics";
import SalesHistory from "@/components/SalesHistory";
import { summarizeSales } from "@/lib/analytics";
import { currency, day } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function OverviewView() {
  const { shift, cash, low, go, data, canOpenPage } = useApp();
  const { current: daily } = summarizeSales(data.sales, day(), 1);
  const checklist = [
    [
      data.products.length > 0,
      "Armá tu catálogo",
      "Agregá tus productos y precios",
      "products",
    ],
    [!!shift, "Abrí tu caja", "Registrá el saldo inicial del día", "cash"],
    [
      data.arca.configured,
      "Conectá con ARCA",
      "Configurá tus credenciales fiscales",
      "settings",
    ],
  ].filter(([, , , target]) => canOpenPage(target));
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          [
            Banknote,
            "Ventas netas de hoy",
            currency(daily.net),
            `${daily.count} tickets de venta hoy`,
            "green",
          ],
          [
            ReceiptText,
            "Ticket promedio de hoy",
            currency(daily.average),
            "Promedio por venta del día",
            "blue",
          ],
          [
            Wallet,
            "Dinero en caja",
            currency(shift ? cash : 0),
            shift ? "Efectivo esperado en caja" : "Abrí la caja para empezar",
            "purple",
          ],
          [
            Package,
            "Productos con stock bajo",
            String(low.length).padStart(2, "0"),
            "Revisar inventario",
            "orange",
          ],
        ].map(([Icon, title, value, sub, color], i) => (
          <article
            className="pan-panel pan-panel-body [&>div]:flex [&>div]:items-center [&>div]:justify-between [&>div]:gap-2 [&>div>span:first-child]:text-xs [&>div>span:first-child]:text-muted-foreground [&>h2]:my-3 [&>h2]:text-2xl [&>h2]:tabular-nums [&>small]:text-[10px] [&>small]:text-muted-foreground [&>h2>small]:text-xs [&>h2>small]:font-normal"
            key={title}
          >
            <div>
              <span>{title}</span>
              <span
                className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${
                  {
                    green:
                      "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
                    blue: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
                    purple:
                      "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
                    orange:
                      "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
                  }[color]
                }`}
              >
                <Icon size={19} />
              </span>
            </div>
            <h2 className="font-heading text-xl font-bold tracking-tight">
              {value}
              {i === 3 && <small className="text-xs"> productos</small>}
            </h2>
            {i === 3 && canOpenPage("products") ? (
              <Button
                className="h-auto p-0 text-xs text-primary hover:text-primary/80"
                onClick={() => go("products")}
                variant="ghost"
              >
                {sub}
                <ArrowUpRight size={13} />
              </Button>
            ) : (
              <small className="text-xs">{sub}</small>
            )}
          </article>
        ))}
      </div>
      <Analytics sales={data.sales} />
      <div className="mb-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px] items-start">
        <section className="min-w-0 overflow-hidden pan-panel">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 [&_p]:mt-1 [&_p]:text-xs [&_p]:text-muted-foreground">
            <div>
              <h3 className="pan-section-title">
                <IconLabel icon={History}>Últimas operaciones</IconLabel>
              </h3>
              <p>Hasta cinco operaciones del historial</p>
            </div>
            {canOpenPage("invoices") && (
              <Button
                className="h-auto p-0 text-xs text-primary hover:text-primary/80"
                onClick={() => go("invoices")}
                variant="ghost"
              >
                Ver todas <ArrowRight size={15} />
              </Button>
            )}
          </div>
          <SalesHistory sales={data.sales} compact />
        </section>
        <section className="min-w-0 overflow-hidden pan-panel">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 [&_p]:mt-1 [&_p]:text-xs [&_p]:text-muted-foreground">
            <h3 className="pan-section-title">
              <IconLabel icon={ListChecks}>Tu negocio en marcha</IconLabel>
            </h3>
            <span className="rounded bg-muted px-2 py-1 text-xs text-muted-foreground">
              {checklist.filter(([done]) => done).length}/{checklist.length}
            </span>
          </div>
          {checklist.map(([done, title, desc, target], i) => (
            <Button
              className="h-auto w-full justify-start gap-3 rounded-none border-0 border-t border-border px-4 py-4 text-left [&>span]:grid [&>span]:size-7 [&>span]:shrink-0 [&>span]:place-items-center [&>span]:rounded-full [&>span]:border [&>span]:border-border [&_small]:mt-1 [&_small]:block [&_small]:text-xs [&_small]:text-muted-foreground [&>svg]:ml-auto"
              key={title}
              onClick={() => go(target)}
              variant="outline"
            >
              <span className={done ? "bg-secondary text-primary" : ""}>
                {done ? <Check size={16} /> : i + 1}
              </span>
              <div>
                <strong className="font-semibold">{title}</strong>
                <small className="text-xs">{desc}</small>
              </div>
              <ChevronRight size={16} />
            </Button>
          ))}
        </section>
      </div>
    </>
  );
}
