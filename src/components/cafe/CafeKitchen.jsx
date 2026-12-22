import { IconLabel } from "@/components/IconLabel";
import { AlarmClock, ChefHat, Maximize, Minimize } from "lucide-react";
import { matchesSearch } from "@/lib/filters";
import { SearchInput } from "@/components/ui/search-input";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { useApp } from "@/app/AppContext";
import { panel, useCafeAction, orderLabel, stageNames } from "./shared";
export default function CafeKitchen() {
  const { data, busy } = useApp(),
    act = useCafeAction();
  const [station, setStation] = useState("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const exit = (event) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [expanded]);
  const minutes = (from, until = now) =>
    Math.max(0, Math.floor((until - Date.parse(from)) / 60000)) || 0;
  const late = (line) =>
    line.stage !== "ready" &&
    minutes(line.sentAt) >= (line.station === "bar" ? 8 : 15);
  const next = { queued: "preparing", preparing: "ready", ready: "served" };
  const work = data.cafe.orders
    .filter((o) => o.status !== "cancelled")
    .flatMap((order) =>
      order.lines
        .filter(
          (l) =>
            ["queued", "preparing", "ready"].includes(l.stage) &&
            (station === "all" || station === l.station) &&
            matchesSearch(
              query,
              l.name,
              order.number,
              orderLabel(order, data.cafe.tables),
              order.waiter,
            ),
        )
        .map((line) => ({ order, line })),
    );
  return (
    <div
      className={
        expanded
          ? "fixed inset-0 z-40 overflow-y-auto bg-background p-4 text-base"
          : "space-y-4"
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            <IconLabel icon={ChefHat}>Comandas en preparación</IconLabel>
          </h2>
          <Button
            variant="outline"
            onClick={() => setExpanded(!expanded)}
            aria-pressed={expanded}
          >
            {expanded ? (
              <Minimize aria-hidden="true" />
            ) : (
              <Maximize aria-hidden="true" />
            )}
            {expanded ? "Salir de pantalla completa" : "Pantalla completa"}
          </Button>
          <SearchInput
            className="w-full sm:w-64"
            aria-label="Buscar comanda"
            placeholder="Buscar producto, mesa o pedido"
            value={query}
            onValueChange={setQuery}
          />
          <div>
            <NativeSelect
              aria-label="Sector de preparación"
              value={station}
              onChange={(e) => setStation(e.target.value)}
            >
              <option value="all">Barra y cocina</option>
              <option value="bar">Barra</option>
              <option value="kitchen">Cocina</option>
            </NativeSelect>
          </div>
        </div>
        <p className="text-sm text-muted-foreground" role="status">
          {work.filter(({ line }) => late(line)).length} ítems demorados · Barra
          8 min · Cocina 15 min
        </p>
        <div className="grid items-start gap-3 lg:grid-cols-3">
          {Object.keys(next).map((stage) => (
            <section key={stage} className="space-y-3">
              <h3 className="font-semibold">
                {stageNames[stage]} ·{" "}
                {work.filter((x) => x.line.stage === stage).length}
              </h3>
              {work
                .filter((x) => x.line.stage === stage)
                .sort((a, b) =>
                  (a.line.sentAt || "").localeCompare(b.line.sentAt || ""),
                )
                .map(({ order, line }) => (
                  <article
                    className={
                      late(line) ? panel + " ring-2 ring-destructive" : panel
                    }
                    key={line.id}
                  >
                    <p className="text-xs text-muted-foreground">
                      #{order.number} · {orderLabel(order, data.cafe.tables)} ·{" "}
                      {line.station === "bar" ? "Barra" : "Cocina"}
                    </p>
                    <h4 className="text-lg font-semibold">
                      {line.qty} × {line.name}
                    </h4>
                    {line.extras.length > 0 && (
                      <p>{line.extras.map((e) => e.name).join(" · ")}</p>
                    )}
                    {line.note && (
                      <p className="rounded bg-amber-100 p-2 font-semibold text-amber-950">
                        {line.note}
                      </p>
                    )}
                    {order.notes && (
                      <p className="text-sm">Pedido: {order.notes}</p>
                    )}
                    <div className="flex flex-wrap gap-2 text-sm">
                      <span>{order.waiter || order.name}</span>
                      <span>
                        ·{" "}
                        {line.stage === "ready"
                          ? `Listo hace ${minutes(line.readyAt || line.stageAt)} min`
                          : `${minutes(line.sentAt)} min desde el envío`}
                      </span>
                      {line.preparingAt && (
                        <span>
                          · Preparación:{" "}
                          {minutes(
                            line.preparingAt,
                            line.readyAt ? Date.parse(line.readyAt) : now,
                          )}{" "}
                          min
                        </span>
                      )}
                      {late(line) && (
                        <strong className="text-destructive">
                          <AlarmClock className="mr-1 inline size-4" />
                          Demorado
                        </strong>
                      )}
                    </div>
                    <Button
                      className="w-full"
                      disabled={busy}
                      onClick={() =>
                        act(`/cafe/orders/${order.id}`, {
                          version: order.version,
                          action: "stage",
                          lineId: line.id,
                          stage: next[stage],
                        })
                      }
                    >
                      {stage === "queued"
                        ? "Preparar"
                        : stage === "preparing"
                          ? "Marcar listo"
                          : "Entregado"}
                    </Button>
                  </article>
                ))}
            </section>
          ))}
        </div>
        {data.cafe.orders.flatMap((order) =>
          order.lines
            .filter(
              (line) =>
                line.stage === "cancelled" &&
                line.sentAt &&
                !line.cancelAcknowledged &&
                (station === "all" || line.station === station),
            )
            .map((line) => (
              <article
                className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-destructive"
                key={line.id}
              >
                <h3 className="font-semibold">
                  CANCELADO · #{order.number} ·{" "}
                  {orderLabel(order, data.cafe.tables)}
                </h3>
                <p>
                  {line.qty} × {line.name} · {line.cancelReason}
                </p>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    act(`/cafe/orders/${order.id}`, {
                      version: order.version,
                      action: "ack-cancel",
                      lineId: line.id,
                    })
                  }
                >
                  Confirmar aviso de cancelación
                </Button>
              </article>
            )),
        )}
        {!work.length && (
          <p className={panel}>
            {query.trim()
              ? "No hay comandas que coincidan con la búsqueda."
              : "No hay comandas pendientes."}
          </p>
        )}
      </div>
    </div>
  );
}
