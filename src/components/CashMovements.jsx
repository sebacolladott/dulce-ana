import { ArrowDownUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import { useApp } from "@/app/AppContext";
import { request } from "@/lib/api";
import { uuid } from "@/lib/uuid";
import { currency, date } from "@/lib/display";

export default function CashMovements() {
  const { shift, data, busy, run, notify, refresh } = useApp();
  const moves = data.cashSummary?.moves ?? [];
  if (!shift) return null;

  function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    form.dataset.operationId ||= uuid();
    void run(async () => {
      await request("/shifts/movements", {
        ...values,
        id: form.dataset.operationId,
        shiftId: shift.id,
        amount: Math.round(Number(values.amount) * 100),
      });
      delete form.dataset.operationId;
      form.reset();
      await refresh();
      notify("Movimiento de efectivo registrado.");
    });
  }

  return (
    <section className="mb-5 grid gap-5 pan-panel pan-panel-body lg:grid-cols-2">
      <form className="space-y-3" onSubmit={save}>
        <h3 className="flex items-center gap-2 font-semibold">
          <ArrowDownUp size={17} /> Movimientos de efectivo
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tipo">
            <NativeSelect name="type">
              <option value="retiro">Retiro</option>
              <option value="gasto">Gasto</option>
              <option value="ingreso">Ingreso</option>
            </NativeSelect>
          </Field>
          <Field label="Importe">
            <Input name="amount" type="number" min=".01" step=".01" required />
          </Field>
        </div>
        <Field label="Motivo">
          <Input name="reason" maxLength="120" required />
        </Field>
        <Button type="submit" disabled={busy}>
          Registrar movimiento
        </Button>
      </form>
      <div className="space-y-3">
        <h3 className="font-semibold">Movimientos de la jornada</h3>
        {moves.length ? (
          <ul className="max-h-48 divide-y divide-border overflow-y-auto">
            {moves.map((move) => (
              <li
                key={move.id}
                className="flex flex-wrap justify-between gap-2 py-2 text-sm"
              >
                <span className="capitalize">
                  {move.type} · {move.reason}
                  <small className="block text-muted-foreground">
                    {date(move.at)}
                  </small>
                </span>
                <strong>{currency(move.amount)}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Todavía no hay ingresos, retiros ni gastos.
          </p>
        )}
      </div>
    </section>
  );
}
