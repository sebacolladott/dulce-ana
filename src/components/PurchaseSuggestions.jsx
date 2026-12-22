import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { IconLabel } from "@/components/IconLabel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useApp } from "@/app/AppContext";
import { formatQuantity, roundQuantity, unitInfo } from "@catalog";

export default function PurchaseSuggestions({ records, products, onPrepare }) {
  const { data } = useApp();
  const [minimums, setMinimums] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("pan.purchase.minimums")) ?? {};
    } catch {
      return {};
    }
  });
  const [selected, setSelected] = useState("");
  const [recipeId, setRecipe] = useState("");
  const [batches, setBatches] = useState({});
  const sales = new Map();
  const demand = new Map();
  const lastPurchases = new Map();
  const cutoff = Date.now() - 14 * 86400000;
  for (const sale of data.sales) {
    if (
      sale.environment === "homologation" ||
      !["internal", "authorized", "refunded"].includes(sale.status) ||
      Date.parse(sale.createdAt) < cutoff
    )
      continue;
    for (const line of sale.lines ?? []) {
      const id = line.stockProductId || line.id;
      sales.set(
        id,
        (sales.get(id) ?? 0) +
          Math.sign(sale.total) * (line.creditQty ?? line.qty),
      );
    }
  }
  for (const recipe of records.recipe) {
    const count = Number(batches[recipe.id]) || 0;
    for (const line of recipe.ingredients)
      demand.set(
        line.productId,
        (demand.get(line.productId) ?? 0) + count * line.qty,
      );
  }
  for (const purchase of [...records.purchase].sort((a, b) =>
    b.at.localeCompare(a.at),
  )) {
    for (const line of purchase.lines)
      if (!lastPurchases.has(line.productId)) {
        lastPurchases.set(line.productId, {
          supplierId: purchase.supplierId,
          unitCost: line.unitCost,
        });
      }
  }
  const groups = new Map();
  for (const product of products) {
    const step = unitInfo(product.unit).step;
    const recent = Math.max(0, sales.get(product.id) ?? 0) / 2;
    const planned = demand.get(product.id) ?? 0;
    const minimum = Number(minimums[product.id] ?? 5);
    const qty = roundQuantity(
      Math.ceil(
        (Math.max(recent, minimum) + planned - product.stock) / step - 1e-8,
      ) * step,
    );
    if (qty <= 0) continue;
    const previous = lastPurchases.get(product.id);
    const supplier = previous?.supplierId ?? "";
    if (!groups.has(supplier)) groups.set(supplier, []);
    groups
      .get(supplier)
      .push({
        product,
        qty,
        minimum,
        recent,
        planned,
        unitCost: previous?.unitCost ?? product.unitCost,
      });
  }
  return (
    <section className="pan-panel pan-panel-body space-y-3 xl:col-span-2">
      <h3 className="pan-section-title">
        <IconLabel icon={ClipboardList}>Compras sugeridas</IconLabel>
      </h3>
      <p className="text-sm text-muted-foreground">
        Reponé el mayor valor entre el stock mínimo y una semana de demanda
        según las ventas de los últimos 14 días, más los insumos de las tandas
        que planifiques acá.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <NativeSelect
            aria-label="Producto para ajustar stock mínimo"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
          >
            <option value="">Ajustar mínimo de un producto</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </NativeSelect>
          {selected && (
            <label className="block text-sm">
              Stock mínimo
              <Input
                key={selected}
                type="number"
                min="0"
                max="100000"
                step={
                  unitInfo(
                    products.find((product) => product.id === selected)?.unit,
                  ).step
                }
                defaultValue={minimums[selected] ?? 5}
                onBlur={(event) => {
                  if (!event.target.value || !event.target.validity.valid)
                    return;
                  const next = {
                    ...minimums,
                    [selected]: Number(event.target.value),
                  };
                  setMinimums(next);
                  try {
                    localStorage.setItem(
                      "pan.purchase.minimums",
                      JSON.stringify(next),
                    );
                  } catch {
                    /* session only */
                  }
                }}
              />
            </label>
          )}
        </div>
        <div className="space-y-2">
          <NativeSelect
            aria-label="Receta para planificar"
            value={recipeId}
            onChange={(event) => setRecipe(event.target.value)}
          >
            <option value="">Planificar tandas de una receta</option>
            {records.recipe.map((recipe) => (
              <option key={recipe.id} value={recipe.id}>
                {data.products.find(
                  (product) => product.id === recipe.productId,
                )?.name ?? recipe.id}
              </option>
            ))}
          </NativeSelect>
          {recipeId && (
            <label className="block text-sm">
              Tandas previstas
              <Input
                type="number"
                min="0"
                max="100000"
                step="1"
                value={batches[recipeId] ?? ""}
                onChange={(event) => {
                  if (event.target.validity.valid)
                    setBatches({ ...batches, [recipeId]: event.target.value });
                }}
              />
            </label>
          )}
        </div>
      </div>
      {[...groups].map(([supplier, items]) => (
        <details className="rounded-lg border p-3" key={supplier} open>
          <summary className="cursor-pointer font-medium">
            {records.supplier.find((item) => item.id === supplier)?.name ??
              "Sin proveedor previo"}{" "}
            · {items.length}
          </summary>
          <ul className="my-3 divide-y text-sm">
            {items.map(({ product, qty, recent, minimum, planned }) => (
              <li
                key={product.id}
                className="flex flex-wrap justify-between gap-2 py-2"
              >
                <span>
                  {product.name}
                  <small className="ml-2 text-muted-foreground">
                    Stock {product.stock} · mínimo {minimum} · demanda{" "}
                    {roundQuantity(recent)} · tandas {roundQuantity(planned)}
                  </small>
                </span>
                <strong>{formatQuantity(qty, product.unit)}</strong>
              </li>
            ))}
          </ul>
          <Button variant="outline" onClick={() => onPrepare(supplier, items)}>
            Preparar compra
          </Button>
        </details>
      ))}
      {!groups.size && (
        <p className="text-sm text-muted-foreground">
          No hay faltantes según los valores actuales.
        </p>
      )}
    </section>
  );
}
