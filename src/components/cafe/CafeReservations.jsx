import { IconLabel } from "@/components/IconLabel";
import { CalendarDays, Save } from "lucide-react";
import { useState } from "react";
import { DatePicker } from "@/components/ui/date-picker";
import FilteredList from "@/components/FilteredList";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import { useApp } from "@/app/AppContext";
import { uuid } from "@/lib/uuid";
import { panel, useCafeAction } from "./shared";
export default function CafeReservations({ onNew }) {
  const { data, busy } = useApp(),
    act = useCafeAction();
  const [date, setDate] = useState("");
  const [dateError, setDateError] = useState("");
  return (
    <div className="space-y-4">
      <section className={panel}>
        <h2 className="text-lg font-semibold"><IconLabel icon={CalendarDays}>Reservas</IconLabel></h2>
        <form
          className="grid items-end gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!date) {
              setDateError("Elegí la fecha de la reserva.");
              return;
            }
            const form = e.currentTarget,
              { time, ...v } = Object.fromEntries(new FormData(form));
            act(
              "/cafe/reservations",
              {
                ...v,
                id: uuid(),
                at: new Date(`${date}T${time}`).toISOString(),
                guests: Number(v.guests),
              },
              () => {
                form.reset();
                setDate("");
                setDateError("");
              },
            );
          }}
        >
          <Field label="Nombre de la reserva">
            <Input name="name" required />
          </Field>
          <Field label="Teléfono">
            <Input name="phone" />
          </Field>
          <Field label="Fecha" error={dateError}>
            <DatePicker
              label="Fecha de la reserva"
              value={date}
              onValueChange={(value) => {
                setDate(value);
                setDateError("");
              }}
            />
          </Field>
          <Field label="Hora">
            <Input type="time" name="time" required />
          </Field>
          <Field label="Personas">
            <Input
              type="number"
              min="1"
              max="100"
              name="guests"
              defaultValue="2"
              required
            />
          </Field>
          <Field label="Mesa asignada">
            <NativeSelect name="tableId">
              <option value="">Asignar al llegar</option>
              {data.cafe.tables
                .filter((t) => t.active !== false)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.seats} lugares
                  </option>
                ))}
            </NativeSelect>
          </Field>
          <Field label="Observaciones de reserva">
            <Textarea name="notes" />
          </Field>
          <Button disabled={busy}><Save aria-hidden="true" /> Guardar reserva</Button>
        </form>
      </section>
      <FilteredList
        items={data.cafe.reservations
          .filter((r) => r.status === "reserved")
          .sort((a, b) => a.at.localeCompare(b.at))}
        search="Buscar reserva"
        fields={(r) => [
          r.name,
          r.phone,
          r.notes,
          data.cafe.tables.find((t) => t.id === r.tableId)?.name,
        ]}
        dateField={(r) => r.at}
      >
        {(results) => (
          <div className="grid gap-3 xl:grid-cols-2">
            {results.map((r) => (
              <article className={panel} key={r.id}>
                <h3 className="font-semibold">
                  {r.name} · {r.guests} personas
                </h3>
                <p>{new Date(r.at).toLocaleString("es-AR")}</p>
                <p className="text-sm">
                  {r.phone} ·{" "}
                  {data.cafe.tables.find((t) => t.id === r.tableId)?.name ||
                    "Mesa a asignar"}
                </p>
                {r.notes && <p>{r.notes}</p>}
                <div className="flex gap-2">
                  <Button
                    disabled={busy}
                    onClick={() =>
                      onNew({ ...r, kind: "table", reservationId: r.id })
                    }
                  >
                    Recibir y abrir pedido
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      act("/cafe/reservations", { id: r.id, action: "cancel" })
                    }
                  >
                    Cancelar reserva
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </FilteredList>
    </div>
  );
}
