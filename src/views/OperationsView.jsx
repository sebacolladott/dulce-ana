import Orders from "@/components/Orders";
import {Planner,WastePanel} from "@/components/ProductionInsights";
import PurchaseSuggestions from "@/components/PurchaseSuggestions";
import PriceEditor from "@/components/PriceEditor";
import ProfitReport from "@/components/ProfitReport";
import { IconLabel } from "@/components/IconLabel";
import {
  ArrowLeftRight,
  BookOpen,
  Factory,
  History,
  Minus,
  PackagePlus,
  Plus,
  Printer,
  RefreshCw,
  Save,
  ScanBarcode,
  SlidersHorizontal,
  Tags,
  Truck,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useApp } from "@/app/AppContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import { currency, date } from "@/lib/display";
import { request } from "@/lib/api";
import { uuid } from "@/lib/uuid";
import { barcodeLabel, printBarcodeLabel } from "@/lib/barcode";
import { formatQuantity, tracksStock, unitInfo } from "@catalog";

const cents = (value) => Math.round(Number(value) * 100);
const formData = (event) =>
  Object.fromEntries(new FormData(event.currentTarget));
const emptyLine = () => ({ key: uuid(), productId: "", qty: "", unitCost: "" });

function ProductSelect({ products, ...props }) {
  return (
    <NativeSelect required {...props}>
      <option value="">Seleccioná un producto</option>
      {products.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name} · {unitInfo(p.unit).symbol}
        </option>
      ))}
    </NativeSelect>
  );
}

function Lines({ lines, setLines, products, costs }) {
  function update(key, field, value) {
    setLines(
      lines.map((line) =>
        line.key === key ? { ...line, [field]: value } : line,
      ),
    );
  }

  return (
    <div className="space-y-3">
      {lines.map((line, index) => {
        const product = products.find((item) => item.id === line.productId);
        const { step, symbol } = unitInfo(product?.unit);
        return (
          <div
            key={line.key}
            className="grid items-end gap-2 rounded-lg border border-border p-2 sm:grid-cols-[2fr_1fr_auto]"
          >
            <Field label={`Producto ${index + 1}`} className="min-w-0">
              <ProductSelect
                products={products}
                value={line.productId}
                onChange={(e) => update(line.key, "productId", e.target.value)}
              />
            </Field>
            <Field label={`Cantidad (${symbol})`} className="min-w-0">
              <Input
                type="number"
                required
                min={step}
                max="100000"
                step={step}
                value={line.qty}
                onChange={(e) => update(line.key, "qty", e.target.value)}
              />
            </Field>
            {costs && (
              <Field label="Costo unitario (ARS)" className="min-w-0">
                <Input
                  type="number"
                  required
                  min="0"
                  step=".01"
                  value={line.unitCost}
                  onChange={(e) => update(line.key, "unitCost", e.target.value)}
                />
              </Field>
            )}
            {lines.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  setLines(lines.filter((item) => item.key !== line.key))
                }
              >
                <Minus aria-hidden="true" /> Quitar línea
              </Button>
            )}
          </div>
        );
      })}
      <Button
        type="button"
        variant="outline"
        onClick={() => setLines([...lines, emptyLine()])}
      >
        <Plus aria-hidden="true" /> Agregar línea
      </Button>
    </div>
  );
}

function HistoryList({ rows, children }) {
  if (!rows.length)
    return (
      <p className="text-sm text-muted-foreground">Todavía no hay registros.</p>
    );
  return (
    <ul className="max-h-96 divide-y divide-border overflow-y-auto rounded-lg border border-border">
      {rows.map((row) => (
        <li key={row.id} className="px-3 py-2 text-sm">
          {children(row)}
        </li>
      ))}
    </ul>
  );
}

function Purchases({ records, products, submit, busy, nameOf }) {
  const [lines, setLines] = useState(() => [emptyLine()]);
  const [purchaseSupplier, setPurchaseSupplier] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const supplier = records.supplier.find((item) => item.id === supplierId);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <PurchaseSuggestions
        records={records}
        products={products}
        onPrepare={(supplier, items) => {
          setPurchaseSupplier(supplier);
          setLines(
            items.map(({ product, qty, unitCost }) => ({
              key: uuid(),
              productId: product.id,
              qty,
              unitCost:
                unitCost === undefined ? "" : (unitCost / 100).toFixed(2),
            })),
          );
          document
            .getElementById("receive-purchase")
            ?.scrollIntoView({ block: "nearest" });
        }}
      />
      <section className="space-y-4 pan-panel pan-panel-body">
        <h3 className="pan-section-title">
          <IconLabel icon={Truck}>Proveedores</IconLabel>
        </h3>
        <NativeSelect
          aria-label="Proveedor para editar"
          value={supplierId}
          onChange={(e) => setSupplierId(e.target.value)}
        >
          <option value="">Nuevo proveedor</option>
          {records.supplier.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </NativeSelect>
        <form
          key={supplierId}
          onSubmit={(event) =>
            submit(
              event,
              "suppliers",
              { ...formData(event), id: supplier?.id },
              !supplier,
            )
          }
          className="space-y-3"
        >
          <Field label="Nombre">
            <Input name="name" required defaultValue={supplier?.name} />
          </Field>
          <Field label="Contacto">
            <Input name="contact" defaultValue={supplier?.contact} />
          </Field>
          <Button type="submit" disabled={busy}>
            <Save aria-hidden="true" /> Guardar proveedor
          </Button>
        </form>
      </section>
      <section className="space-y-4 pan-panel pan-panel-body">
        <h3 className="pan-section-title">
          <IconLabel icon={PackagePlus}>Recibir compra</IconLabel>
        </h3>
        <form
          id="receive-purchase"
          className="space-y-3"
          onSubmit={(event) =>
            submit(
              event,
              "purchases",
              {
                ...formData(event),
                lines: lines.map((item) => ({
                  productId: item.productId,
                  qty: Number(item.qty),
                  unitCost: cents(item.unitCost),
                })),
              },
              true,
              () => {
                setLines([emptyLine()]);
                setPurchaseSupplier("");
              },
            )
          }
        >
          <Field label="Proveedor">
            <NativeSelect
              name="supplierId"
              required
              value={purchaseSupplier}
              onChange={(event) => setPurchaseSupplier(event.target.value)}
            >
              <option value="">Seleccioná un proveedor</option>
              {records.supplier.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Factura o remito">
            <Input name="document" />
          </Field>
          <Lines products={products} lines={lines} setLines={setLines} costs />
          <Button type="submit" disabled={busy}>
            <PackagePlus aria-hidden="true" /> Registrar entrada
          </Button>
        </form>
      </section>
      <section className="space-y-3 pan-panel pan-panel-body xl:col-span-2">
        <h3 className="pan-section-title">
          <IconLabel icon={History}>Historial de compras</IconLabel>
        </h3>
        <HistoryList rows={records.purchase}>
          {(row) => (
            <>
              {date(row.at)} ·{" "}
              {
                records.supplier.find((item) => item.id === row.supplierId)
                  ?.name
              }{" "}
              · {row.document || "Sin referencia"} · {currency(row.total)}
              <ul className="mt-1 text-xs text-muted-foreground">
                {row.lines.map((line) => (
                  <li key={line.productId}>
                    {nameOf(line.productId)} · {line.qty} ×{" "}
                    {currency(line.unitCost)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </HistoryList>
      </section>
    </div>
  );
}

function Inventory({ records, products, allProducts, submit, busy, nameOf }) {
  const [productId, setProductId] = useState("");
  const [filter, setFilter] = useState("");
  const [type, setType] = useState("ajuste");
  const { step } = unitInfo(
    products.find((item) => item.id === productId)?.unit,
  );
  return (
    <div className="space-y-4">
      <WastePanel products={allProducts} moves={records.stockMovement}/>
      <form
        className="space-y-3 pan-panel pan-panel-body"
        onSubmit={(event) => {
          const values = formData(event);
          submit(
            event,
            "adjustments",
            {
              productId,
              type,
              reason: values.reason,
              qty: Number(values.qty) * (type === "merma" ? -1 : 1),
            },
            true,
          );
        }}
      >
        <h3 className="pan-section-title">
          <IconLabel icon={SlidersHorizontal}>Ajuste y merma</IconLabel>
        </h3>
        <div className="grid gap-2 md:grid-cols-3">
          <Field label="Producto">
            <ProductSelect
              products={products}
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
            />
          </Field>
          <Field label="Tipo">
            <NativeSelect
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="ajuste">Ajuste</option>
              <option value="merma">Merma</option>
            </NativeSelect>
          </Field>
          <Field
            label={
              type === "merma"
                ? "Cantidad descartada"
                : "Cantidad a sumar o restar"
            }
          >
            <Input
              name="qty"
              type="number"
              step={step}
              min={type === "merma" ? step : undefined}
              required
            />
          </Field>
        </div>
        <Field label="Motivo">
          <Input name="reason" required />
        </Field>
        <Button type="submit" disabled={busy}>
          <ArrowLeftRight aria-hidden="true" /> Registrar movimiento
        </Button>
      </form>
      <section className="space-y-3 pan-panel pan-panel-body">
        <h3 className="pan-section-title">
          <IconLabel icon={History}>Historial de inventario</IconLabel>
        </h3>
        <NativeSelect
          aria-label="Filtrar movimientos por producto"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Todos los productos</option>
          {allProducts.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </NativeSelect>
        <HistoryList
          rows={records.stockMovement.filter(
            (row) => !filter || row.productId === filter,
          )}
        >
          {(row) => (
            <>
              {date(row.at)} · <strong>{nameOf(row.productId)}</strong> ·{" "}
              {row.type} · {row.qty > 0 ? "+" : ""}
              {formatQuantity(row.qty, row.unit)} ·{" "}
              {formatQuantity(row.before, row.unit)} →{" "}
              {formatQuantity(row.after, row.unit)}
              {row.reason && (
                <span className="ml-2 text-muted-foreground">{row.reason}</span>
              )}
            </>
          )}
        </HistoryList>
      </section>
    </div>
  );
}

function Production({ sales, records, products, submit, busy, nameOf }) {
  const productionForm=useRef(null);
  const [plannedRecipe, setPlannedRecipe] = useState("");
  const [plannedBatches, setPlannedBatches] = useState(1);
  const plan = records.recipe.find((item) => item.productId === plannedRecipe);
  const needs =
    plan?.ingredients.map((ingredient) => ({
      ...ingredient,
      stock:
        products.find((product) => product.id === ingredient.productId)
          ?.stock ?? 0,
    })) ?? [];
  const capacity = needs.length
    ? Math.max(
        0,
        Math.min(
          ...needs.map(({ stock, qty }) =>
            Math.floor(Math.round(stock * 1000) / Math.round(qty * 1000)),
          ),
        ),
      )
    : 0;
  const [productId, setProductId] = useState("");
  const [lines, setLines] = useState(() => [emptyLine()]);
  function select(id) {
    setProductId(id);
    const saved = records.recipe.find(
      (row) => row.productId === id,
    )?.ingredients;
    setLines(
      saved ? saved.map((line) => ({ ...line, key: uuid() })) : [emptyLine()],
    );
  }
  const recipe = records.recipe.find((row) => row.productId === productId);
  const { step, symbol } = unitInfo(
    products.find((item) => item.id === productId)?.unit,
  );
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Planner sales={sales} recipes={records.recipe} products={products} busy={busy} onPrepare={(id,count)=>{
 setPlannedRecipe(id);
 setPlannedBatches(count);
 productionForm.current?.scrollIntoView({block:"center"});
 productionForm.current?.elements.namedItem("batches")?.focus({preventScroll:true});
}}/>
      <form
        className="space-y-3 pan-panel pan-panel-body"
        onSubmit={(event) =>
          submit(event, "recipes", {
            productId,
            qty: Number(formData(event).qty),
            ingredients: lines.map((line) => ({
              productId: line.productId,
              qty: Number(line.qty),
            })),
          })
        }
      >
        <h3 className="pan-section-title">
          <IconLabel icon={BookOpen}>Receta</IconLabel>
        </h3>
        <Field label="Producto final">
          <ProductSelect
            products={products}
            value={productId}
            onChange={(e) => select(e.target.value)}
          />
        </Field>
        <Field label={`Rendimiento de una tanda (${symbol})`}>
          <Input
            key={productId}
            name="qty"
            type="number"
            min={step}
            step={step}
            required
            defaultValue={recipe?.qty}
          />
        </Field>
        <Lines
          products={products.filter((item) => item.id !== productId)}
          lines={lines}
          setLines={setLines}
        />
        <Button type="submit" disabled={busy}>
          <Save aria-hidden="true" /> Guardar receta
        </Button>
      </form>
      <form ref={productionForm}
        className="space-y-3 pan-panel pan-panel-body"
        onSubmit={(event) => {
          const values = formData(event);
          submit(
            event,
            "production",
            { productId: values.productId, batches: Number(values.batches) },
            true,
          );
        }}
      >
        <h3 className="pan-section-title">
          <IconLabel icon={Factory}>Registrar producción</IconLabel>
        </h3>
        <Field label="Receta">
          <NativeSelect
            name="productId"
            required
            value={plannedRecipe}
            onChange={(e) => setPlannedRecipe(e.target.value)}
          >
            <option value="">Elegí una receta</option>
            {records.recipe.map((item) => (
              <option key={item.id} value={item.id}>
                {nameOf(item.productId)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Tandas">
          <Input
            name="batches"
            type="number"
            min="1"
            max="1000"
            required
            value={plannedBatches}
            onChange={(e) => setPlannedBatches(e.target.value)}
          />
        </Field>
        {plan && (
          <div
            className="space-y-2 rounded-lg border p-3 text-sm"
            role="status"
          >
            <p>
              Con el stock actual podés producir{" "}
              <strong>
                {capacity} tandas · {capacity * plan.qty} de{" "}
                {nameOf(plan.productId)}
              </strong>
              .
            </p>
            {Number(plannedBatches) > capacity && (
              <ul className="space-y-1">
                {needs
                  .filter(
                    ({ qty, stock }) =>
                      Math.round(qty * plannedBatches * 1000) >
                      Math.round(stock * 1000),
                  )
                  .map(({ productId, qty, stock }) => {
                    const unit = products.find(
                      (product) => product.id === productId,
                    )?.unit;
                    return (
                      <li key={productId}>
                        Faltan{" "}
                        {formatQuantity(
                          Math.round((qty * plannedBatches - stock) * 1000) /
                            1000,
                          unit,
                        )}{" "}
                        de {nameOf(productId)}.
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        )}
        <Button
          type="submit"
          disabled={
            busy ||
            !records.recipe.length ||
            (plan && Number(plannedBatches) > capacity)
          }
        >
          <Factory aria-hidden="true" /> Registrar tanda
        </Button>
      </form>
      <section className="space-y-3 pan-panel pan-panel-body xl:col-span-2">
        <h3 className="pan-section-title">
          <IconLabel icon={History}>Historial de producción</IconLabel>
        </h3>
        <HistoryList rows={records.production}>
          {(row) => (
            <>
              {date(row.at)} · {nameOf(row.productId)} · {row.batches} tanda(s)
              · {row.qty} producido ·{" "}
              {row.totalCost === null
                ? "Costo pendiente"
                : currency(row.totalCost)}
            </>
          )}
        </HistoryList>
      </section>
    </div>
  );
}

function Costs({ products }) {
  return (
    <section className="overflow-x-auto pan-panel">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="p-3">Producto</th>
            <th className="p-3">Costo unitario</th>
            <th className="p-3">Precio final</th>
            <th className="p-3">Margen estimado</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id} className="border-b last:border-0">
              <td className="p-3">{p.name}</td>
              <td className="p-3">
                {p.unitCost === undefined ? "Sin costo" : currency(p.unitCost)}
              </td>
              <td className="p-3">{currency(p.price)}</td>
              <td className="p-3">
                {p.unitCost === undefined
                  ? "—"
                  : `${currency(p.price - p.unitCost)} · ${(((p.price - p.unitCost) / p.price) * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="p-3 text-xs text-muted-foreground">
        Margen sobre el precio final, usando el costo cargado o promedio. La
        producción incluye los insumos registrados.
      </p>
    </section>
  );
}

function Labels({ products, scale, submit, notify, busy }) {
  const labels = products.filter((p) => /^\d{13}$/.test(p.barcode || p.sku));
  async function print(event) {
    event.preventDefault();
    const values = formData(event);
    const product = products.find((item) => item.id === values.productId);
    const source = product && barcodeLabel(product.barcode || product.sku);
    if (!source) return notify("El producto necesita un EAN-13 válido.", true);
    try {
      await printBarcodeLabel(
        source,
        () => notify("Diálogo de impresión abierto."),
        Number(values.copies),
      );
    } catch (error) {
      notify(error.message, true);
    }
  }
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <form className="space-y-3 pan-panel pan-panel-body" onSubmit={print}>
        <h3 className="pan-section-title">
          <IconLabel icon={Tags}>Imprimir etiquetas</IconLabel>
        </h3>
        <Field label="Producto">
          <ProductSelect name="productId" products={labels} />
        </Field>
        <Field label="Cantidad de etiquetas">
          <Input
            name="copies"
            type="number"
            min="1"
            max="100"
            defaultValue="1"
            required
          />
        </Field>
        <Button type="submit" disabled={!labels.length}>
          <Printer aria-hidden="true" /> Imprimir lote
        </Button>
      </form>
      <form
        className="space-y-3 pan-panel pan-panel-body"
        onSubmit={(event) => {
          const values = formData(event);
          submit(event, "scale", {
            ...values,
            weightDecimals: Number(values.weightDecimals),
            amountDecimals: Number(values.amountDecimals),
          });
        }}
      >
        <h3 className="pan-section-title">
          <IconLabel icon={ScanBarcode}>Códigos de balanza EAN-13</IconLabel>
        </h3>
        <p className="text-xs text-muted-foreground">
          Formato de 2 dígitos de prefijo, 5 de PLU y 5 de peso o importe, más
          verificador. Dejá en blanco los prefijos que no uses.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Prefijo de peso">
            <Input
              name="weightPrefix"
              pattern="2[0-9]"
              maxLength="2"
              defaultValue={scale?.weightPrefix}
            />
          </Field>
          <Field label="Decimales de peso">
            <Input
              name="weightDecimals"
              type="number"
              min="0"
              max="3"
              required
              defaultValue={scale?.weightDecimals ?? 3}
            />
          </Field>
          <Field label="Prefijo de importe">
            <Input
              name="amountPrefix"
              pattern="2[0-9]"
              maxLength="2"
              defaultValue={scale?.amountPrefix}
            />
          </Field>
          <Field label="Decimales de importe">
            <Input
              name="amountDecimals"
              type="number"
              min="0"
              max="2"
              required
              defaultValue={scale?.amountDecimals ?? 2}
            />
          </Field>
        </div>
        <Button type="submit" disabled={busy}>
          <Save aria-hidden="true" /> Guardar formato
        </Button>
      </form>
    </div>
  );
}

export default function OperationsView() {
  const { data, busy, notify, refresh, run, operationTabsVisible } = useApp();
  const [selectedTab, setTab] = useState("purchase");
  const tab = operationTabsVisible.some(([id]) => id === selectedTab)
    ? selectedTab
    : operationTabsVisible[0]?.[0];
  const [records, setRecords] = useState(null);
  const [error, setError] = useState("");
  const products = data.products.filter((item) =>
    tracksStock(item, data.config),
  );
  const nameOf = (id) =>
    data.products.find((item) => item.id === id)?.name ?? id;
  async function load() {
    setRecords(await request("/operations"));
    setError("");
  }
  useEffect(() => {
    load().catch((error) => setError(error.message));
  }, [tab]);

  function submit(event, endpoint, values, reset = false, afterSave) {
    event.preventDefault();
    const form = event.currentTarget;
    form.dataset.operationId ||= uuid();
    void run(async () => {
      await request(
        `/operations/${endpoint}`,
        ["recipes", "scale"].includes(endpoint)
          ? values
          : { ...values, id: values.id ?? form.dataset.operationId },
      );
      delete form.dataset.operationId;
      if (reset) form.reset();
      afterSave?.();
      await Promise.all([load(), refresh()]);
      notify("Operación guardada.");
    });
  }

  const props = { products, records, submit, busy, nameOf };
  return (
    <div className="space-y-4">
      <nav
        aria-label="Operaciones del negocio"
        className="flex flex-wrap gap-2"
      >
        {operationTabsVisible.map(([id, label, Icon]) => (
          <Button
            key={id}
            variant={tab === id ? "default" : "outline"}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            <Icon aria-hidden="true" />
            {label}
          </Button>
        ))}
      </nav>
      {error && (
        <p role="alert" className="text-destructive">
          {error}{" "}
          <Button variant="outline" onClick={() => run(load)}>
            <RefreshCw aria-hidden="true" /> Reintentar
          </Button>
        </p>
      )}
      {!records && !error && (
        <p className="text-muted-foreground">Cargando operaciones…</p>
      )}
      {records && tab === "preorders" && <Orders orders={records.preorder??[]} submit={submit} load={load}/> }
      {records && tab === "purchase" && <Purchases {...props} />}
      {records && tab === "stock" && (
        <Inventory {...props} allProducts={data.products} />
      )}
      {records && tab === "production" && <Production {...props} sales={data.sales} />}
      {records && tab === "cost" && (
        <>
          <PriceEditor history={records.priceChange??[]} load={load}/>
          <ProfitReport records={records} />
          <Costs products={data.products} />
        </>
      )}
      {tab === "labels" && (
        <Labels
          products={data.products}
          scale={data.config.scale}
          submit={submit}
          notify={notify}
          busy={busy}
        />
      )}
    </div>
  );
}




