import { DialogTitle } from "@/components/ui/dialog";
import {
  formatQuantity,
  quantityUnits,
  unitInfo,
  validQuantity,
} from "@catalog";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/ui/amount-input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared";
import { currency, types } from "@/lib/display";
import { salePayments } from "@/lib/payments";
import { amountCents } from "@/register-input";
import { useApp } from "@/app/AppContext";

export default function FiscalNoteDialog() {
  const { modal, issueFiscalNote, busy } = useApp();
  const { sale, operation } = modal;
  const credit = operation === "credit";
  const [mode, setMode] = useState("all");
  const [entries, setEntries] = useState({});
  const [debitAmount, setDebitAmount] = useState("");
  const [affectsCash, setAffectsCash] = useState(credit);
  const balance = sale.creditBalance;
  const vates = [...new Set(sale.lines.map((line) => line.vat))];
  const byAmount = mode === "amount";
  const items = credit
    ? balance.flatMap((remaining, index) => {
        if (remaining.total <= 0) return [];
        if (mode === "all") return [{ index, qty: remaining.qty }];
        if (!entries[index]?.trim()) return [];
        return [
          byAmount
            ? { index, amount: amountCents(entries[index]) }
            : { index, qty: Number(entries[index]) },
        ];
      })
    : [];
  const invalid = items.some(({ index, qty, amount }) =>
    byAmount
      ? !Number.isSafeInteger(amount) ||
        amount <= 0 ||
        amount > balance[index].total
      : !validQuantity(qty, sale.lines[index].unit) ||
        qty <= 0 ||
        qty > balance[index].qty,
  );
  const total = credit
    ? invalid
      ? 0
      : items.reduce((sum, { index, qty, amount }) => {
          if (byAmount) return sum + amount;
          const remaining = balance[index];
          const units = BigInt(quantityUnits(remaining.qty));
          return (
            sum +
            Number(
              (BigInt(remaining.total) * BigInt(quantityUnits(qty)) +
                units / 2n) /
                units,
            )
          );
        }, 0)
    : amountCents(debitAmount);
  const noteName = credit ? "Nota de crédito" : "Nota de débito";
  const originalNumber = `${String(sale.config.pos).padStart(5, "0")}-${String(sale.number).padStart(8, "0")}`;
  const production = sale.environment !== "homologation";

  return (
    <>
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        {noteName}
      </DialogTitle>
      <p className="my-3 text-sm text-muted-foreground">
        {types[sale.type]} {originalNumber} · {sale.customer.name}
        {!production && " · Homologación"}
      </p>
      <form
        className="space-y-4"
        onSubmit={(event) =>
          issueFiscalNote(
            event,
            credit ? { items, expectedTotal: total } : { amount: total },
          )
        }
      >
        {credit ? (
          <>
            <Field label="Qué acreditar">
              <NativeSelect
                value={mode}
                onChange={(event) => {
                  setMode(event.target.value);
                  setEntries({});
                }}
              >
                <option value="all">Todo el saldo disponible</option>
                <option value="quantity">Parcial por cantidad</option>
                <option value="amount">Parcial por importe</option>
              </NativeSelect>
            </Field>
            {mode !== "all" && (
              <div className="max-h-56 space-y-3 overflow-y-auto rounded-lg border p-3">
                {balance.map((remaining, index) => {
                  if (remaining.total <= 0) return null;
                  const props = {
                    value: entries[index] || "",
                    onChange: (event) =>
                      setEntries({ ...entries, [index]: event.target.value }),
                  };
                  return (
                    <Field
                      key={index}
                      label={`${sale.lines[index].name} · ${formatQuantity(remaining.qty, sale.lines[index].unit)} · ${currency(remaining.total)} disponible`}
                    >
                      {byAmount ? (
                        <AmountInput
                          {...props}
                          aria-invalid={invalid && Boolean(entries[index])}
                        />
                      ) : (
                        <Input
                          {...props}
                          type="number"
                          min={unitInfo(sale.lines[index].unit).step}
                          max={remaining.qty}
                          step={unitInfo(sale.lines[index].unit).step}
                        />
                      )}
                    </Field>
                  );
                })}
              </div>
            )}
            {!byAmount && production && (
              <Label className="flex items-center gap-2">
                <Checkbox name="restock" defaultChecked />
                Reponer las cantidades seleccionadas al autorizar
              </Label>
            )}
          </>
        ) : (
          <>
            <Field label="Importe final del cargo">
              <AmountInput
                required
                value={debitAmount}
                onChange={(event) => setDebitAmount(event.target.value)}
              />
            </Field>
            {sale.type !== 11 && (
              <Field label="Alícuota de IVA">
                <NativeSelect name="vat" required>
                  {vates.map((vat) => (
                    <option key={vat} value={vat}>
                      {vat}%
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
          </>
        )}
        <Field label="Motivo">
          <Textarea name="reason" required maxLength={200} />
        </Field>
        {production && (
          <Label className="flex items-center gap-2">
            <Checkbox
              name="affectsCash"
              checked={affectsCash}
              onCheckedChange={(value) => setAffectsCash(value === true)}
            />
            {credit
              ? "Registrar el reintegro en la caja actual"
              : "Registrar el cobro en la caja actual"}
          </Label>
        )}
        {production && affectsCash && credit && sale.payments && (
          <p className="text-sm">
            El reintegro se distribuye entre los medios de pago originales.
          </p>
        )}
        {production && affectsCash && !(credit && sale.payments) && (
          <Field label="Medio de pago">
            <NativeSelect
              name="payment"
              defaultValue={salePayments(sale)[0].method}
            >
              {["Efectivo", "Débito", "Crédito", "Transferencia"].map(
                (payment) => (
                  <option key={payment}>{payment}</option>
                ),
              )}
            </NativeSelect>
          </Field>
        )}
        {invalid && (
          <p role="alert" className="text-sm text-destructive">
            Revisá los importes y las cantidades disponibles.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <strong>{total > 0 ? currency(total) : currency(0)}</strong>
          <Button
            type="submit"
            disabled={busy || invalid || !(total > 0)}
            data-primary-action
          >
            {busy
              ? "Solicitando autorización…"
              : `Emitir ${noteName.toLowerCase()}`}
          </Button>
        </div>
      </form>
    </>
  );
}
