import { validQuantity } from "@catalog";
import { Label } from "@/components/ui/label";
import { uuid } from "@/lib/uuid";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState, useRef, useEffect } from "react";
import { registerKey, editEntry, amountCents } from "@/register-input";
import {
  Banknote,
  Delete,
  Keyboard,
  Printer,
  ScanBarcode,
  ShoppingBasket,
} from "lucide-react";
const money = (c) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
  }).format(c / 100);
export default function RegisterKeypad({
  touch,
  total,
  onCode,
  onManual,
  onUndo,
  onCancel,
  onSubtotal,
  onCash,
  onOpenCash,
  onReprint,
  canCheckout,
  hasLines,
  notify,
}) {
  const inputRef = useRef(null);
  const focus = () => inputRef.current?.focus({ preventScroll: touch });
  const [entry, setEntry] = useState(""),
    [qty, setQty] = useState(null),
    [mode, setMode] = useState("amount"),
    [name, setName] = useState("Artículo varios"),
    [vat, setVat] = useState(21),
    [keysOverride, setShowKeys] = useState(null);
  const showKeys = keysOverride ?? touch;
  useEffect(() => {
    focus();
  }, []);
  useEffect(() => {
    const handle = (e) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector("[role=dialog]")
      )
        return;
      if (e.key === "F6") {
        e.preventDefault();
        setMode((m) => (m === "amount" ? "code" : "amount"));
        setEntry("");
        focus();
        return;
      }
      const input = inputRef.current;
      const editingOther =
        e.target !== input &&
        e.target?.closest?.("input,select,textarea,[contenteditable=true]");
      if (editingOther) return;
      if (e.ctrlKey && e.key === "Backspace" && hasLines) {
        e.preventDefault();
        if (!e.repeat) onUndo();
        focus();
        return;
      }
      const action = registerKey(e);
      if (!action) return;
      // Enter on an explicitly focused button keeps its normal keyboard behavior.
      if (
        action.type === "enter" &&
        e.target !== input &&
        e.target?.closest?.("button,a")
      )
        return;
      e.preventDefault();
      if (action.type === "insert" || action.type === "backspace") {
        const start = e.target === input ? input.selectionStart : entry.length,
          end = e.target === input ? input.selectionEnd : entry.length;
        setEntry((previous) => editEntry(previous, action, start, end, mode));
        focus();
        return;
      }
      if (e.repeat) return;
      if (action.type === "quantity") {
        key("×");
        focus();
      }
      if (action.type === "mode") {
        setMode((m) => (m === "amount" ? "code" : "amount"));
        setEntry("");
        focus();
      }
      if (action.type === "add" || action.type === "enter") {
        if (entry.trim()) add();
        else if (action.type === "enter") {
          if (onOpenCash) onOpenCash();
          else if (canCheckout) onSubtotal();
        }
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  function key(k) {
    if (k === "C") {
      setEntry("");
      setQty(null);
      return;
    }
    if (k === "⌫") {
      setEntry(entry.slice(0, -1));
      return;
    }
    if (k === "×") {
      const n = Number(entry.replace(",", "."));
      if (!validQuantity(n, "kg") || n <= 0 || n > 100000)
        return notify(
          "Ingresá una cantidad positiva con hasta tres decimales.",
          true,
        );
      setQty(n);
      setEntry("");
      return;
    }
    setEntry((previous) =>
      editEntry(
        previous,
        {
          type: "insert",
          value: k,
        },
        previous.length,
        previous.length,
        mode,
      ),
    );
    focus();
  }
  function add() {
    if (mode === "code") {
      if (!onCode(entry, qty)) {
        inputRef.current?.select();
        return;
      }
    } else {
      const price = amountCents(entry);
      if (price === null || price <= 0)
        return notify("Ingresá un importe mayor a cero.", true);
      if (qty != null && !Number.isInteger(qty))
        return notify("El importe libre requiere una cantidad entera.", true);
      onManual({
        id: `manual-${uuid()}`,
        manual: true,
        name: name.trim() || "Artículo varios",
        qty: qty ?? 1,
        price,
        vat,
      });
    }
    setEntry("");
    setQty(null);
    focus();
  }
  return (
    <section className="pan-panel pan-panel-body">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 [&>div]:flex [&>div]:items-center [&>div]:gap-2 [&>small]:text-[10px] [&>small]:text-muted-foreground">
        <div>
          <ShoppingBasket size={18} />
          <strong className="font-semibold">Modo caja</strong>
        </div>
        <small className="text-xs">Venta rápida por importe o código</small>
      </div>
      <div className="rounded-xl border-[3px] border-secondary bg-[#203d37] p-3 text-lime-100 [&>div]:flex [&>div]:items-center [&>div]:justify-between [&>div]:gap-2 [&>div]:text-[10px] [&>div]:tracking-wider [&>div:last-child]:border-t [&>div:last-child]:border-lime-100/20 [&>div:last-child]:pt-2 [&_strong]:text-xl [&>input]:h-auto [&>input]:border-0 [&>input]:bg-transparent [&>input]:px-0 [&>input]:py-1 [&>input]:text-right [&>input]:font-mono [&>input]:text-3xl [&>input]:font-semibold [&>input]:text-lime-100 [&>input]:shadow-none [&>input]:placeholder:text-lime-100/40 [&>input]:focus-visible:ring-0">
        <div>
          <span>{mode === "amount" ? "IMPORTE UNITARIO" : "CÓDIGO / PLU"}</span>
          <span>CANT. {qty ?? "—"}</span>
        </div>
        <Input
          ref={inputRef}
          autoFocus
          aria-label={
            mode === "amount"
              ? "Importe de teclado"
              : "Escanear código o ingresar PLU"
          }
          inputMode={
            mode === "amount"
              ? showKeys && touch
                ? "none"
                : "decimal"
              : "text"
          }
          value={entry}
          placeholder={
            mode === "amount"
              ? "0,00"
              : "Escaneá o escribí el código y pulsá Enter"
          }
          onChange={(e) => setEntry(e.target.value.slice(0, 50))}
          data-register-entry
        />
        <div>
          <span>SUBTOTAL</span>
          <strong className="font-semibold">{money(total)}</strong>
        </div>
      </div>
      <div className="my-3 flex gap-2 [&>button]:flex-1 [&>button]:text-xs">
        <Button
          onClick={() => {
            setMode("amount");
            setEntry("");
            focus();
          }}
          aria-pressed={mode === "amount"}
          variant={mode === "amount" ? "default" : "outline"}
        >
          <Banknote aria-hidden="true" /> Importe libre
        </Button>
        <Button
          onClick={() => {
            setMode("code");
            setEntry("");
            focus();
          }}
          aria-pressed={mode === "code"}
          variant={mode === "code" ? "default" : "outline"}
        >
          <ScanBarcode aria-hidden="true" /> Escanear / PLU
        </Button>
      </div>
      {mode === "amount" && (
        <div className="mb-3 grid grid-cols-[1fr_90px] gap-3 [&_label]:text-[11px] [&_label]:text-muted-foreground [&_input]:mt-1 [&_select]:mt-1">
          <Label>
            Descripción
            <Input
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
            />
          </Label>
          <Label>
            IVA
            <NativeSelect
              value={vat}
              onChange={(e) => setVat(Number(e.target.value))}
            >
              {[0, 10.5, 21, 27].map((v) => (
                <option value={v} key={v}>
                  {v}%
                </option>
              ))}
            </NativeSelect>
          </Label>
        </div>
      )}
      <Button
        className="mb-2 h-8 text-xs"
        aria-expanded={showKeys}
        onClick={() => setShowKeys(!showKeys)}
        variant="outline"
      >
        <Keyboard aria-hidden="true" />
        {showKeys
          ? "Ocultar teclado en pantalla"
          : "Mostrar teclado en pantalla"}
      </Button>
      {showKeys && (
        <div className="pan-number-pad mb-3 grid grid-cols-4 gap-2 [&>button]:h-10 [&>button]:text-lg [&>button]:font-bold">
          {[
            "7",
            "8",
            "9",
            "×",
            "4",
            "5",
            "6",
            "⌫",
            "1",
            "2",
            "3",
            "C",
            "0",
            "00",
            ".",
            "Agregar",
          ].map((k) => (
            <Button
              className={
                k !== "Agregar" && Number.isNaN(Number(k))
                  ? "bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900"
                  : ""
              }
              key={k}
              onClick={() => (k === "Agregar" ? add() : key(k))}
              title={
                k === "×"
                  ? "Ingresar cantidad"
                  : k === "C"
                    ? "Limpiar entrada"
                    : k === "⌫"
                      ? "Borrar dígito"
                      : undefined
              }
              variant={Number.isNaN(Number(k)) ? "secondary" : "outline"}
            >
              {k === "⌫" ? <Delete size={19} /> : k}
            </Button>
          ))}
        </div>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2 [&>button]:text-[11px]">
        <Button disabled={!hasLines} onClick={onUndo} variant="outline">
          Corregir última · Ctrl+⌫
        </Button>
        <Button disabled={!hasLines} onClick={onCancel} variant="outline">
          Cancelar venta
        </Button>
        <Button onClick={onReprint} variant="outline">
          <Printer size={15} />
          Último ticket
        </Button>
        <Button disabled={!canCheckout} onClick={onSubtotal} variant="outline">
          Subtotal
        </Button>
        <Button
          className="col-span-2 h-11 justify-between px-3 [&>span]:text-[10px] [&>span]:font-normal"
          disabled={!onOpenCash && !canCheckout}
          onClick={onOpenCash || onCash}
          variant="default"
        >
          {onOpenCash ? (
            <>
              ABRIR CAJA <span>Enter con entrada vacía</span>
            </>
          ) : (
            <>
              EFECTIVO <span>Cobrar y calcular vuelto →</span>
            </>
          )}
        </Button>
      </div>
      <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
        Numpad: Enter agrega; con entrada vacía{" "}
        {onOpenCash ? "abre la caja" : "abre el cobro"} · + agrega · * cantidad
        · / importe/código · F9 cobrar
      </p>
    </section>
  );
}
