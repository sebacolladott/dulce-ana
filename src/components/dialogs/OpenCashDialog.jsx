import { DialogTitle } from "@/components/ui/dialog";
import { useRef, useState } from "react";
import { Delete, Wallet } from "lucide-react";
import { useApp } from "@/app/AppContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared";
import { amountCents, editEntry, registerKey } from "@/register-input";

const keys = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", "00", ","];

export default function OpenCashDialog() {
  const { busy, save, terminalShifts } = useApp();
  const amountInput = useRef(null);
  const [entry, setEntry] = useState("");
  const opening = entry ? amountCents(entry) : 0;
  const terminalName = terminalShifts.find(
    (shift) => shift.terminalName,
  )?.terminalName;

  function useKey(action) {
    const input = amountInput.current;
    input?.focus();
    input?.setSelectionRange(input.value.length, input.value.length);
    setEntry((previous) => (action ? editEntry(previous, action) : ""));
  }

  return (
    <form
      className="space-y-3 pt-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && opening !== null) {
          save(event, "/shifts/open", (values) => ({
            opening,
            terminalName: values.terminalName,
          }));
        }
      }}
    >
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        Abrir caja
      </DialogTitle>
      <Field
        label="Efectivo inicial (ARS)"
        error={opening === null ? "Ingresá un importe válido." : undefined}
      >
        <Input
          className="h-14 text-right font-mono text-2xl tabular-nums md:text-2xl"
          ref={amountInput}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={entry}
          disabled={busy}
          onChange={(event) => {
            if (/^\d*(?:[.,]\d{0,2})?$/.test(event.target.value)) {
              setEntry(event.target.value);
            }
          }}
          onKeyDown={(event) => {
            const action = registerKey(event);
            if (action?.type === "enter") {
              event.preventDefault();
              if (!event.repeat) event.currentTarget.form?.requestSubmit();
            } else if (
              action?.type === "insert" &&
              event.code.startsWith("Numpad")
            ) {
              event.preventDefault();
              const { selectionStart, selectionEnd } = event.currentTarget;
              setEntry((previous) =>
                editEntry(previous, action, selectionStart, selectionEnd),
              );
            }
          }}
        />
      </Field>
      <div
        className="grid grid-cols-3 gap-2"
        role="group"
        aria-label="Teclado de efectivo inicial"
      >
        {keys.map((key) => (
          <Button
            key={key}
            type="button"
            variant="outline"
            className="h-10 font-mono text-base"
            disabled={busy}
            onClick={() => useKey({ type: "insert", value: key })}
          >
            {key}
          </Button>
        ))}
        <Button
          type="button"
          variant="ghost"
          className="col-span-2"
          disabled={busy || !entry}
          onClick={() => useKey()}
        >
          Limpiar
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-label="Borrar último dígito"
          disabled={busy || !entry}
          onClick={() => useKey({ type: "backspace" })}
        >
          <Delete aria-hidden="true" />
        </Button>
      </div>
      <details className="text-sm text-muted-foreground">
        <summary className="cursor-pointer">Nombre de caja (opcional)</summary>
        <Input
          className="mt-2"
          name="terminalName"
          aria-label="Nombre de caja"
          defaultValue={terminalName}
          maxLength={60}
          disabled={busy}
        />
      </details>
      <Button
        type="submit"
        className="h-11 w-full"
        disabled={busy || opening === null}
        data-primary-action
      >
        <Wallet aria-hidden="true" />
        {busy
          ? "Abriendo caja…"
          : opening === 0
            ? "Abrir con $0"
            : "Abrir caja"}{" "}
        <kbd className="ml-auto text-xs">Enter</kbd>
      </Button>
    </form>
  );
}
