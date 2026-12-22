import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { currency } from "@/lib/display";
import { suggestedPrice } from "@/lib/prices";
import { request } from "@/lib/api";
import { useApp } from "@/app/AppContext";

const money = (n) => (n == null ? "—" : currency(n));
const margin = (cost, price) =>
  cost == null || !price
    ? "—"
    : (((price - cost) / price) * 100).toLocaleString("es-AR", {
        maximumFractionDigits: 1,
      }) + " %";
export default function PriceEditor({ history, load }) {
  const { data, busy, run, refresh, notify } = useApp();
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("percent");
  const [rate, setRate] = useState("");
  const [step, setStep] = useState(1);
  const [skip, setSkip] = useState([]);
  const [review, setReview] = useState(null);
  const products = data.products.filter(
    (p) =>
      (!category || p.category === category) &&
      [p.name, p.sku].some((v) =>
        v?.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  const rows =
    review ??
    products.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      unit: p.unit ?? "unit",
      oldPrice: p.price,
      oldCost: p.unitCost ?? null,
      price: suggestedPrice(p, mode, rate, step),
    }));
  const eligible = (r) => r.price !== null && r.price !== r.oldPrice;
  const selected = rows.filter((r) => eligible(r) && !skip.includes(r.id));
  const ids = new Map(products.map((p) => [p.id, p.name]));
  const past = history
    .filter((h) => ids.has(h.productId))
    .sort((a, b) => b.at.localeCompare(a.at));
  function save() {
    run(async () => {
      const result = await request("/operations/prices", { changes: review });
      setReview(null);
      setRate("");
      setSkip([]);
      notify("Precios actualizados: " + result.count);
      await Promise.all([refresh(), load()]);
    });
  }
  return (
    <section className="pan-panel pan-panel-body space-y-4">
      <h3 className="pan-section-title">Actualización de precios</h3>
      <fieldset
        disabled={!!review || busy}
        className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-5 [&_select]:block [&_select]:h-9 [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:bg-background [&_select]:px-2"
      >
        <label>
          Producto o código
          <Input
            type="search"
            placeholder="Buscar…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          Categoría
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Todas</option>
            {[...new Set(data.products.map((p) => p.category))]
              .sort()
              .map((c) => (
                <option key={c}>{c}</option>
              ))}
          </select>
        </label>
        <label>
          Calcular por
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setRate("");
            }}
          >
            <option value="percent">Variación del precio</option>
            <option value="margin">Margen objetivo</option>
          </select>
        </label>
        <label>
          {mode === "percent" ? "Variación (%)" : "Margen (%)"}
          <Input
            inputMode="decimal"
            placeholder={mode === "percent" ? "Ej. 10 o -5" : "Ej. 35"}
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </label>
        <label>
          Redondear hacia arriba
          <select
            value={step}
            onChange={(e) => setStep(Number(e.target.value))}
          >
            {[1, 100, 1000, 5000, 10000].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? "Al centavo" : currency(n)}
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      <p className="text-xs text-muted-foreground">
        {mode === "margin"
          ? "Margen de 0 a menos de 100 % sobre el precio final. Se usa el costo unitario cargado o promedio, sin comisiones. Se excluyen costos vacíos o en cero."
          : "Usá entre −99,99 % y 999,99 %. El ajuste se aplica sobre el precio actual."}{" "}
        Los importes sin cambios o fuera de rango quedan excluidos.
      </p>
      <div className="max-h-80 overflow-auto">
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums [&_td]:p-2 [&_th]:p-2 [&_tr]:border-b">
          <thead className="sticky top-0 bg-background">
            <tr>
              <th>
                {!review && (
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todos los precios modificados"
                    checked={
                      !!selected.length &&
                      selected.length === rows.filter(eligible).length
                    }
                    onChange={(e) =>
                      setSkip(
                        e.target.checked
                          ? skip.filter((id) => !ids.has(id))
                          : [...new Set([...skip, ...ids.keys()])],
                      )
                    }
                  />
                )}
              </th>
              <th className="text-left">Producto</th>
              <th>Costo</th>
              <th>Actual</th>
              <th>Nuevo</th>
              <th>Margen actual</th>
              <th>Margen nuevo</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  {!review && (
                    <input
                      type="checkbox"
                      aria-label={r.name}
                      disabled={!eligible(r)}
                      checked={eligible(r) && !skip.includes(r.id)}
                      onChange={(e) =>
                        setSkip(
                          e.target.checked
                            ? skip.filter((id) => id !== r.id)
                            : [...skip, r.id],
                        )
                      }
                    />
                  )}
                </td>
                <td className="text-left">{r.name}</td>
                <td>{money(r.oldCost)}</td>
                <td>{money(r.oldPrice)}</td>
                <td className="font-semibold text-primary">{money(r.price)}</td>
                <td>{margin(r.oldCost, r.oldPrice)}</td>
                <td
                  className={
                    r.price && r.price < r.oldCost ? "text-destructive" : ""
                  }
                >
                  {margin(r.oldCost, r.price)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>Sin productos para estos filtros.</p>}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>
          {selected.length} cambios ·{" "}
          {selected.filter((r) => r.oldCost > r.price).length} por debajo del
          costo
        </span>
        {review ? (
          <>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setReview(null)}
            >
              Volver
            </Button>
            <Button disabled={busy} onClick={save}>
              Confirmar {review.length} cambios
            </Button>
          </>
        ) : (
          <Button
            disabled={busy || !selected.length || selected.length > 1000}
            onClick={() => setReview(selected)}
          >
            Revisar cambios
          </Button>
        )}
        {selected.length > 1000 && "Filtrá hasta 1000 productos por lote."}
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-semibold">
          Historial de costos y precios · {past.length}
        </summary>
        <p className="my-2 text-xs text-muted-foreground">
          Cambios registrados desde la versión 0.20.0 según los filtros de
          producto y categoría.
        </p>
        <div className="max-h-64 overflow-auto">
          {past.map((h) => (
            <div
              className="grid gap-2 border-b py-2 text-xs sm:grid-cols-4"
              key={h.id}
            >
              <span>
                {new Date(h.at).toLocaleString("es-AR")} · {h.source}
              </span>
              <b>{ids.get(h.productId)}</b>
              <span>
                Costo {money(h.oldCost)} → {money(h.cost)}
              </span>
              <span>
                Precio {money(h.oldPrice)} → {money(h.price)}
              </span>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
