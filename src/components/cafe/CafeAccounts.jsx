import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Field } from "@/components/shared";
import { useApp } from "@/app/AppContext";
import { uuid } from "@/lib/uuid";
import { currency } from "@/lib/display";
import { useCafeAction, orderLabel } from "./shared";
export default function CafeAccounts({ order, mode, onClose }) {
  const { data, busy } = useApp(),
    act = useCafeAction();
  const [version] = useState(order.version);
  const [diners, setDiners] = useState(() =>
    order.diners?.length
      ? order.diners
      : Array.from({ length: order.guests }, (_, i) => ({
          id: uuid(),
          name: `Comensal ${i + 1}`,
        })),
  );
  const [allocations, setAllocations] = useState(() =>
    Object.fromEntries(order.lines.map((l) => [l.id, { ...l.diners }])),
  );
  const [sourceId, setSourceId] = useState("");
  const [sourceVersion, setSourceVersion] = useState(null);
  const [selected, setSelected] = useState(diners[0]?.id);
  const lines = order.lines.filter((l) => l.stage !== "cancelled");
  const sources = data.cafe.orders.filter(
    (o) =>
      o.id !== order.id &&
      o.status === "open" &&
      o.lines.length &&
      !o.saleIds.length,
  );
  const changed = order.version !== version;
  const remaining = (l) =>
    l.qty -
    Object.values(allocations[l.id] || {}).reduce(
      (n, q) => n + Number(q || 0),
      0,
    );
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogTitle>
          {mode === "merge"
            ? "Unir otra cuenta a este pedido"
            : "Dividir por comensal"}
        </DialogTitle>
        <DialogDescription>
          {mode === "merge"
            ? `La cuenta #${order.number} conserva su mesa. Los productos y su estado de preparación se trasladan completos; la mesa de origen queda libre. Solo se unen cuentas sin comprobantes registrados.`
            : "Asigná cantidades enteras de cada producto a cada persona. Cada comensal se cobra por separado; los consumos ya pagados no se pueden reasignar. Los productos que agregues después se asignan inicialmente al primer comensal."}
        </DialogDescription>
        {changed && (
          <p role="alert" className="text-destructive">
            El pedido cambió. Cerrá y volvé a abrir para cargar la versión
            actual.
          </p>
        )}
        {mode === "merge" ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const source = data.cafe.orders.find((o) => o.id === sourceId);
              if (!source) return;
              act(
                `/cafe/orders/${order.id}`,
                { action: "merge", version, sourceId, sourceVersion },
                onClose,
              );
            }}
          >
            <Field label="Cuenta de origen">
              <NativeSelect
                required
                value={sourceId}
                onChange={(e) => {
                  setSourceId(e.target.value);
                  setSourceVersion(
                    sources.find((o) => o.id === e.target.value)?.version,
                  );
                }}
              >
                <option value="">Elegí una cuenta</option>
                {sources.map((o) => (
                  <option key={o.id} value={o.id}>
                    #{o.number} · {orderLabel(o, data.cafe.tables)} · {o.name} ·{" "}
                    {currency(o.balance)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {!sources.length && <p>No hay otras cuentas abiertas para unir.</p>}
            <Button disabled={busy || changed || !sourceId}>
              Confirmar unión de cuentas
            </Button>
          </form>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              act(
                `/cafe/orders/${order.id}`,
                {
                  action: "assign-diners",
                  version,
                  diners,
                  allocations: lines.map((l) => ({
                    lineId: l.id,
                    quantities: allocations[l.id] || {},
                  })),
                },
                onClose,
              );
            }}
          >
            <div className="flex items-end gap-2">
              <Field label="Comensal">
                <NativeSelect
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {diners.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Button
                type="button"
                variant="outline"
                disabled={diners.length >= 100}
                onClick={() => {
                  const d = {
                    id: uuid(),
                    name: `Comensal ${diners.length + 1}`,
                  };
                  setDiners([...diners, d]);
                  setSelected(d.id);
                }}
              >
                Agregar persona
              </Button>
            </div>
            <Field label="Nombre del comensal">
              <Input
                required
                maxLength={60}
                value={diners.find((d) => d.id === selected)?.name || ""}
                onChange={(e) =>
                  setDiners(
                    diners.map((d) =>
                      d.id === selected ? { ...d, name: e.target.value } : d,
                    ),
                  )
                }
              />
            </Field>
            <div className="space-y-3">
              {lines.map((l) => (
                <div
                  key={l.id}
                  className="grid grid-cols-[1fr_90px] items-center gap-3 rounded-lg border p-3"
                >
                  <div>
                    <strong>{l.name}</strong>
                    <p className="text-xs text-muted-foreground">
                      {l.qty} unidades · {remaining(l)} sin asignar ·{" "}
                      {currency(l.price)} por unidad
                    </p>
                  </div>
                  <Input
                    aria-label={`Cantidad de ${l.name} para ${diners.find((d) => d.id === selected)?.name}`}
                    type="number"
                    min="0"
                    max={l.qty}
                    step="1"
                    value={allocations[l.id]?.[selected] || 0}
                    onChange={(e) =>
                      setAllocations({
                        ...allocations,
                        [l.id]: {
                          ...allocations[l.id],
                          [selected]: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setAllocations(
                  Object.fromEntries(
                    lines.map((l) => [
                      l.id,
                      {
                        ...allocations[l.id],
                        [selected]:
                          (allocations[l.id]?.[selected] || 0) +
                          Math.max(0, remaining(l)),
                      },
                    ]),
                  ),
                )
              }
            >
              Asignar lo restante a esta persona
            </Button>
            <div className="grid gap-2 sm:grid-cols-2">
              {diners.map((d) => (
                <p key={d.id} className="rounded-lg bg-muted p-2 text-sm">
                  {d.name}:{" "}
                  {currency(
                    lines.reduce(
                      (n, l) => n + l.price * (allocations[l.id]?.[d.id] || 0),
                      0,
                    ),
                  )}
                </p>
              ))}
            </div>
            {lines.some((l) => remaining(l) !== 0) && (
              <p className="text-sm text-amber-800 dark:text-amber-300">
                Repartí todas las unidades antes de guardar.
              </p>
            )}
            <Button
              disabled={
                busy ||
                changed ||
                !lines.length ||
                lines.some((l) => remaining(l) !== 0)
              }
            >
              Guardar división por comensal
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
