import { X, Save } from "lucide-react";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared";
import { useApp } from "@/app/AppContext";
import { useMemo, useState } from "react";
import {
  Barcode,
  Download,
  Lock,
  LockOpen,
  Printer,
  ScanBarcode,
} from "lucide-react";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { unitInfo, units } from "@catalog";
import {
  barcodeLabel,
  generateBarcode,
  printBarcodeLabel,
} from "@/lib/barcode";

const categories = [
  "General",
  "Panadería",
  "Facturas",
  "Bollería",
  "Pastelería",
  "Tortas",
  "Galletitas",
  "Alfajores",
  "Repostería",
  "Sandwichería",
  "Empanadas",
  "Pizzas",
  "Comidas preparadas",
  "Rotisería",
  "Cafetería",
  "Infusiones",
  "Bebidas frías",
  "Jugos",
  "Aguas",
  "Gaseosas",
  "Lácteos",
  "Quesos",
  "Fiambres",
  "Carnes",
  "Frutas",
  "Verduras",
  "Almacén",
  "Dietética",
  "Sin TACC",
  "Vegano",
  "Congelados",
  "Helados",
  "Golosinas",
  "Snacks",
  "Frutos secos",
  "Harinas",
  "Cereales",
  "Conservas",
  "Salsas",
  "Combos",
  "Insumos",
  "Envases",
  "Servicios",
  "Otros",
];

export default function ProductDialog() {
  const { modal, save, busy, data, notify, setModal } = useApp();
  const item = modal.item;
  const [unit, setUnit] = useState(item?.unit ?? "unit");
  const [tracked, setTracked] = useState(item?.stockTracked !== false);
  const [sku, setSku] = useState(item?.sku ?? "");
  const [barcode, setBarcode] = useState(item?.barcode ?? "");
  const [locked, setLocked] = useState(item?.barcodeLocked === true);
  const [category, setCategory] = useState(item?.category ?? "General");
  const options = [
    ...new Set([...categories, ...data.products.map((p) => p.category)]),
  ]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "es"));
  const code = barcode.trim() || sku.trim();
  const label = useMemo(() => barcodeLabel(code), [code]);
  const changedLockedCode = item?.barcodeLocked && code !== item.barcode;
  const { symbol, step } = unitInfo(unit);

  function generate() {
    const generated = generateBarcode(data.products);
    setBarcode(generated);
    if (!sku.trim()) setSku(generated);
    notify("Código de barras generado.");
  }

  function toggleLock() {
    if (!locked) setBarcode(code);
    setLocked(!locked);
    notify(
      locked
        ? "Código desbloqueado. Guardá el producto para aplicar el cambio."
        : "Código bloqueado. Guardá el producto para aplicar el cambio.",
    );
  }

  async function printLabel() {
    try {
      await printBarcodeLabel(label, () =>
        notify("Diálogo de impresión abierto."),
      );
    } catch (error) {
      notify(error.message, true);
    }
  }

  return (
    <form
      onSubmit={(event) =>
        save(event, "/products", (values) => ({
          id: item?.id,
          name: values.name,
          sku: sku.trim() || barcode.trim(),
          barcode: barcode.trim(),
          barcodeLocked: locked,
          price: Math.round(Number(values.price) * 100),
          unitCost:
            values.unitCost ===
            (item?.unitCost === undefined ? "" : String(item.unitCost / 100))
              ? undefined
              : values.unitCost
                ? Math.round(Number(values.unitCost) * 100)
                : null,
          stock: tracked
            ? Number(values.stock)
            : unit === (item?.unit ?? "unit")
              ? (item?.stock ?? 0)
              : 0,
          stockTracked: tracked,
          unit,
          category: category === "__custom" ? values.customCategory : category,
          vat: Number(values.vat),
        }))
      }
      className="flex min-h-0 min-w-0 flex-col"
    >
      <header className="shrink-0 border-b border-border px-5 py-4 pr-14 sm:px-6 sm:pr-16">
        <DialogTitle className="text-xl font-bold tracking-tight">
          {item ? "Editar producto" : "Nuevo producto"}
        </DialogTitle>
        <DialogDescription className="mt-1.5">
          Configurá cómo se identifica, vende y controla este producto.
        </DialogDescription>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6 [&_[data-slot=input]]:h-9 [&_[data-slot=native-select]]:h-9">
        <div className="grid gap-5 sm:grid-cols-2">
          <fieldset className="min-w-0 rounded-xl border border-border px-4 pt-1 pb-1">
            <legend className="px-1.5 text-sm font-semibold">
              Datos del producto
            </legend>
            <Field label="Nombre">
              <Input name="name" required defaultValue={item?.name} />
            </Field>
            <Field label="Categoría">
              <NativeSelect
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
                <option value="__custom">Crear categoría…</option>
              </NativeSelect>
            </Field>
            {category === "__custom" && (
              <Field label="Nueva categoría">
                <Input name="customCategory" maxLength={120} required />
              </Field>
            )}
            <Field label="Código interno / PLU">
              <Input
                name="sku"
                required={!barcode.trim()}
                maxLength={50}
                value={sku}
                onChange={(event) => setSku(event.target.value)}
              />
            </Field>
          </fieldset>
          <fieldset className="min-w-0 rounded-xl border border-border px-4 pt-1 pb-1">
            <legend className="px-1.5 text-sm font-semibold">
              Venta e inventario
            </legend>
            <div className="grid grid-cols-2 gap-x-3">
              <Field label="Unidad de venta">
                <NativeSelect
                  name="unit"
                  value={unit}
                  onChange={(event) => setUnit(event.target.value)}
                >
                  {Object.entries(units).map(([key, info]) => (
                    <option value={key} key={key}>
                      {info.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={`Precio por ${symbol}`}>
                <AmountInput
                  name="price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  defaultValue={item ? item.price / 100 : ""}
                />
              </Field>
            </div>
            <Field label={`Costo por ${symbol} (opcional)`}>
              <AmountInput
                name="unitCost"
                type="number"
                min="0"
                step=".01"
                defaultValue={
                  item?.unitCost === undefined ? "" : item.unitCost / 100
                }
              />
            </Field>
            <Field label="IVA incluido en el precio">
              <NativeSelect name="vat" defaultValue={item?.vat ?? 21}>
                {[0, 10.5, 21, 27].map((v) => (
                  <option value={v} key={v}>
                    {v}%
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <div
              className={
                tracked
                  ? "grid grid-cols-[minmax(0,1fr)_6rem] gap-x-3"
                  : undefined
              }
            >
              <Field label="Control de stock">
                <NativeSelect
                  value={tracked ? "tracked" : "untracked"}
                  onChange={(event) =>
                    setTracked(event.target.value === "tracked")
                  }
                >
                  <option value="tracked">Controlar existencias</option>
                  <option value="untracked">Vender sin controlar stock</option>
                </NativeSelect>
              </Field>
              {tracked && (
                <Field label={`Stock (${symbol})`}>
                  <Input
                    name="stock"
                    type="number"
                    min="0"
                    step={step}
                    required
                    defaultValue={item?.stock ?? 0}
                  />
                </Field>
              )}
            </div>
          </fieldset>
        </div>

        <section
          aria-labelledby="barcode-heading"
          className="rounded-xl border border-border bg-muted/30 p-4"
        >
          <div className="mb-3 flex items-center gap-2">
            <Barcode size={18} className="text-muted-foreground" />
            <h3 id="barcode-heading" className="font-semibold">
              Código de barras
            </h3>
          </div>
          <div className="grid items-start gap-x-5 gap-y-3 sm:grid-cols-2">
            <div className="min-w-0">
              <Field
                label={locked ? "Código bloqueado" : "Código para escanear"}
                className="mb-2"
                description="Usá un lector o generá un EAN-13 interno."
              >
                <Input
                  name="barcode"
                  className="font-mono"
                  maxLength={50}
                  value={barcode}
                  readOnly={locked}
                  onChange={(event) => setBarcode(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.preventDefault();
                  }}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || locked}
                  onClick={generate}
                >
                  <ScanBarcode /> Generar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !code || (!locked && changedLockedCode)}
                  onClick={toggleLock}
                >
                  {locked ? <LockOpen /> : <Lock />}
                  {locked ? "Desbloquear" : "Bloquear"}
                </Button>
              </div>
              {!locked && changedLockedCode && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Guardá el nuevo código antes de volver a bloquearlo.
                </p>
              )}
            </div>
            {label ? (
              <div className="flex min-w-0 flex-col items-center gap-2 rounded-lg border border-border bg-background px-3 pt-2 pb-3">
                <img src={label} width={230} alt={`Código de barras ${code}`} />
                <div className="flex flex-wrap justify-center gap-2">
                  <Button type="button" variant="outline" onClick={printLabel}>
                    <Printer /> Imprimir
                  </Button>
                  <Button
                    render={<a href={label} download={`codigo-${code}.png`} />}
                    nativeButton={false}
                    variant="outline"
                    onClick={() =>
                      notify("Descarga de la etiqueta PNG iniciada.")
                    }
                  >
                    <Download /> Descargar
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid min-h-24 place-items-center rounded-lg border border-dashed border-border px-3 text-center text-xs text-muted-foreground">
                {code
                  ? "La etiqueta requiere un EAN-13 válido."
                  : "La etiqueta aparecerá al ingresar un EAN-13 válido."}
              </div>
            )}
          </div>
        </section>
      </div>
      <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3 sm:px-6 [&>button]:h-9">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => setModal(null)}
        >
          <X aria-hidden="true" /> Cancelar
        </Button>
        <Button type="submit" disabled={busy} data-primary-action>
          <Save aria-hidden="true" /> {busy ? "Guardando…" : "Guardar producto"}
        </Button>
      </footer>
    </form>
  );
}
