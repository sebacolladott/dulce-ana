import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import { useApp } from "@/app/AppContext";
import { uuid } from "@/lib/uuid";
import { useCafeAction } from "./shared";
export default function NewOrderDialog({ defaults = {}, onClose, onCreated }) {
  const { data, busy } = useApp(),
    act = useCafeAction();
  const [kind, setKind] = useState(defaults.kind || "takeaway");
  const [id] = useState(uuid);
  const tables = data.cafe.tables.filter(
    (t) =>
      t.active !== false &&
      !data.cafe.orders.some(
        (o) =>
          o.tableId === t.id && ["open", "payment_pending"].includes(o.status),
      ),
  );
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>Abrir pedido</DialogTitle>
        <DialogDescription>
          Los productos se cobran al cerrar la cuenta. Abrir una comanda no
          modifica caja ni stock.
        </DialogDescription>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const v = Object.fromEntries(new FormData(e.currentTarget));
            act(
              "/cafe/orders",
              {
                ...v,
                id,
                kind,
                guests: Number(v.guests),
                reservationId: defaults.reservationId,
              },
              onCreated,
            );
          }}
        >
          <Field label="Tipo">
            <NativeSelect
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="table">Mesa</option>
              <option value="takeaway">Para llevar</option>
              <option value="delivery">Delivery</option>
            </NativeSelect>
          </Field>
          {kind === "table" && (
            <Field label="Mesa">
              <NativeSelect
                name="tableId"
                defaultValue={defaults.tableId || ""}
                required
              >
                <option value="">Elegir mesa libre</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.area}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          <Field label="Nombre / referencia">
            <Input
              name="name"
              defaultValue={defaults.name || ""}
              placeholder="Cliente o referencia del pedido"
              autoFocus
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Personas">
              <Input
                name="guests"
                type="number"
                min="1"
                max="100"
                defaultValue={defaults.guests || 1}
                required
              />
            </Field>
            <Field label="Mozo / responsable">
              <Input name="waiter" />
            </Field>
          </div>
          <Field label="Teléfono">
            <Input
              name="phone"
              defaultValue={defaults.phone || ""}
              required={kind === "delivery"}
            />
          </Field>
          {kind === "delivery" && (
            <Field label="Dirección de entrega">
              <Input name="address" required />
            </Field>
          )}
          <Field label="Observaciones">
            <Input
              name="notes"
              defaultValue={defaults.notes || ""}
              placeholder="Horario de retiro, indicaciones…"
            />
          </Field>
          <Button disabled={busy} type="submit" className="w-full">
            Abrir pedido
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
