import { IconLabel } from "@/components/IconLabel";
import { CalendarClock } from "lucide-react";
import { useEffect, useState } from "react";
import { Banknote, BookOpen } from "lucide-react";
import { useApp } from "@/app/AppContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import { currency, date, day } from "@/lib/display";
import { paymentMethods } from "@/lib/payments";
import { request } from "@/lib/api";
import { uuid } from "@/lib/uuid";

function Account({ customerId }) {
  const { shift, run, busy, notify, refresh } = useApp();
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    request(`/operations/accounts/${customerId}`)
      .then((value) => {
        if (active) setAccount(value);
      })
      .catch((error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [customerId]);

  function pay(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    form.dataset.operationId ||= uuid();
    void run(async () => {
      await request("/operations/account-payments", {
        ...values,
        id: form.dataset.operationId,
        customerId,
        shiftId: shift.id,
        amount: Math.round(Number(values.amount) * 100),
      });
      delete form.dataset.operationId;
      form.reset();
      setAccount(await request(`/operations/accounts/${customerId}`));
      await refresh();
      notify("Pago registrado.");
    });
  }

  if (error)
    return (
      <p role="alert" className="text-destructive">
        {error}
      </p>
    );
  if (!account) return <p className="text-muted-foreground">Cargando saldo…</p>;

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="space-y-3 pan-panel pan-panel-body">
        <div className="text-sm text-muted-foreground">
          {account.balance < 0 ? "Saldo a favor" : "Saldo por cobrar"}
        </div>
        <p className="text-3xl font-semibold">
          {currency(Math.abs(account.balance))}
        </p>
        {account.overdue > 0 && (
          <p className="text-sm text-destructive">
            Vencido {currency(account.overdue)}.
          </p>
        )}
        {account.balance > 0 &&
          (shift ? (
            <form onSubmit={pay} className="space-y-3">
              <Field label="Importe del pago">
                <Input
                  name="amount"
                  type="number"
                  min=".01"
                  max={account.balance / 100}
                  step=".01"
                  required
                />
              </Field>
              <Field label="Medio de pago">
                <NativeSelect name="method">
                  {paymentMethods.map((method) => (
                    <option key={method}>{method}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Referencia del pago">
                <Input name="reason" />
              </Field>
              <Button type="submit" disabled={busy}>
                <Banknote />
                Registrar pago
              </Button>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              Abrí la caja de esta terminal para registrar un pago.
            </p>
          ))}
      </section>
      <section className="space-y-3 pan-panel pan-panel-body">
        <h3 className="pan-section-title"><IconLabel icon={CalendarClock}>Movimientos y vencimientos</IconLabel>
        </h3>
        <p className="text-xs text-muted-foreground">
          Los pagos reducen primero las ventas con vencimiento más antiguo.
        </p>
        {!account.charges.length && !account.payments.length && (
          <p className="text-sm text-muted-foreground">
            Todavía no hay movimientos.
          </p>
        )}
        <ul className="max-h-96 divide-y divide-border overflow-y-auto text-sm">
          {[
            ...account.charges,
            ...account.payments.map((payment) => ({
              ...payment,
              payment: true,
            })),
          ]
            .sort((a, b) => b.at.localeCompare(a.at))
            .map((row) => (
              <li
                className="flex flex-wrap justify-between gap-2 py-2"
                key={row.id}
              >
                <div>
                  {row.payment
                    ? `Pago · ${row.method}`
                    : row.amount < 0
                      ? "Devolución"
                      : "Venta a cuenta"}
                  <p className="text-xs text-muted-foreground">
                    {date(row.at)}{" "}
                    {row.dueDate &&
                      `· Vence ${row.dueDate.split("-").reverse().join("/")}`}
                  </p>
                </div>
                <div className="text-right">
                  <strong>{currency(row.amount)}</strong>
                  {row.remaining > 0 && (
                    <p
                      className={`text-xs ${row.dueDate < day() ? "text-destructive" : "text-muted-foreground"}`}
                    >
                      Pendiente {currency(row.remaining)}
                    </p>
                  )}
                </div>
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}

export default function AccountsView() {
  const { data } = useApp();
  const [customerId, setCustomerId] = useState("");
  return (
    <div className="space-y-4">
      <section className="grid items-center gap-3 pan-panel pan-panel-body sm:grid-cols-[auto_minmax(0,28rem)] sm:gap-5">
        <h3 className="flex items-center gap-2 font-semibold">
          <BookOpen size={17} /> Elegí un cliente
        </h3>
        <NativeSelect
          value={customerId}
          aria-label="Cliente de la cuenta"
          onChange={(e) => setCustomerId(e.target.value)}
        >
          <option value="">Seleccioná un cliente</option>
          {data.customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.name}
            </option>
          ))}
        </NativeSelect>
      </section>
      {customerId && <Account key={customerId} customerId={customerId} />}
    </div>
  );
}
