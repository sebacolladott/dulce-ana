import { useState } from "react";
import { useApp } from "@/app/AppContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { currency, day } from "@/lib/display";
import { request } from "@/lib/api";
import { salePayments } from "@/lib/payments";
import { lineAmount } from "@catalog";

const methods = [
  "Débito",
  "Crédito",
  "Transferencia",
  "Mercado Pago QR",
  "Mercado Pago Point",
];

export default function ProfitReport({ records }) {
  const { data, run, refresh, busy, notify } = useApp();
  const [from, setFrom] = useState(() =>
    day(new Date(Date.now() - 29 * 86400000)),
  );
  const [to, setTo] = useState(day);
  const rates = data.config.paymentFeeRates ?? {};
  const products = new Map(
    data.products.map((product) => [product.id, product]),
  );
  const costs = new Map(
    data.products.map((product) => [product.id, product.unitCost]),
  );
  const rows = new Map();
  const getRow = (id, name) => {
    if (!rows.has(id))
      rows.set(id, {
        id,
        name,
        revenue: 0,
        cost: 0,
        waste: 0,
        fees: 0,
        missing: false,
        estimated: false,
        missingFee: false,
      });
    return rows.get(id);
  };
  for (const recipe of records.recipe) {
    const ingredients = recipe.ingredients.map((line) => ({
      ...line,
      cost: products.get(line.productId)?.unitCost,
    }));
    if (ingredients.every((line) => Number.isSafeInteger(line.cost))) {
      costs.set(
        recipe.productId,
        Math.round(
          ingredients.reduce(
            (sum, line) => sum + lineAmount(line.cost, line.qty),
            0,
          ) / recipe.qty,
        ),
      );
    }
  }
  for (const sale of data.sales) {
    if (
      sale.environment === "homologation" ||
      !["internal", "authorized", "refunded"].includes(sale.status)
    )
      continue;
    const inRange = sale.date >= from && sale.date <= to;
    const payments = inRange ? salePayments(sale) : [];
    const saleFee = Math.round(
      payments.reduce(
        (sum, entry) =>
          sum +
          (Math.max(0, entry.amount) *
            (sale.config?.paymentFeeRates?.[entry.method] ??
              rates[entry.method] ??
              0)) /
            100,
        0,
      ),
    );
    const missingFee = payments.some(
      (entry) =>
        entry.amount > 0 &&
        methods.includes(entry.method) &&
        sale.config?.paymentFeeRates?.[entry.method] === undefined &&
        rates[entry.method] === undefined,
    );
    const partialRefund =
      sale.mercadoPago?.adjustments
        ?.filter((entry) => {
          const when = new Date(entry.at ?? entry.createdAt ?? sale.createdAt);
          const date = Number.isNaN(+when) ? sale.date : day(when);
          return date >= from && date <= to;
        })
        .reduce((sum, entry) => sum + entry.cents, 0) ?? 0;
    if (!inRange && !partialRefund) continue;
    let gross = Math.abs(sale.total);
    let recognized = inRange
      ? sale.total + (sale.mercadoPago?.previouslyReconciled ?? 0)
      : 0;
    let feeBalance = saleFee;
    let refundBalance = partialRefund;
    for (const line of sale.lines ?? []) {
      const row = getRow(
        line.stockProductId || line.id,
        products.get(line.stockProductId || line.id)?.name || line.name,
      );
      const cost = line.unitCost ?? costs.get(line.stockProductId || line.id);
      const quantity =
        !inRange || (sale.kind === "credit" && !sale.restock)
          ? 0
          : (line.creditQty ?? line.qty);
      const portion = gross > 0 ? Math.min(1, Math.abs(line.total) / gross) : 0;
      const fee = Math.round(feeBalance * portion);
      const refund = Math.round(refundBalance * portion);
      const revenue = Math.round(recognized * portion);
      row.revenue += revenue - refund;
      recognized -= revenue;
      row.fees += fee;
      row.missingFee ||= missingFee;
      row.missing ||= !Number.isSafeInteger(cost) && quantity > 0;
      row.estimated ||=
        line.unitCost === undefined &&
        Number.isSafeInteger(cost) &&
        quantity > 0;
      if (Number.isSafeInteger(cost))
        row.cost += lineAmount(cost, quantity) * (sale.total < 0 ? -1 : 1);
      gross -= Math.abs(line.total);
      feeBalance -= fee;
      refundBalance -= refund;
    }
  }
  for (const move of records.stockMovement) {
    if (move.type !== "merma") continue;
    const date = day(new Date(move.at));
    if (date < from || date > to) continue;
    const row = getRow(
      move.productId,
      products.get(move.productId)?.name ?? move.productId,
    );
    const cost = move.unitCost ?? costs.get(move.productId);
    row.missing ||= !Number.isSafeInteger(cost);
    row.estimated ||= move.unitCost === undefined && Number.isSafeInteger(cost);
    if (Number.isSafeInteger(cost))
      row.waste += lineAmount(cost, Math.abs(move.qty));
  }
  const items = [...rows.values()];
  const incomplete = items.filter((r) => r.missing || r.missingFee).length;
  const total = (key) => items.reduce((sum, r) => sum + r[key], 0);
  const netSales = total("revenue");
  const profit = netSales - total("cost") - total("waste") - total("fees");
  const percent = (amount, base) =>
    base > 0
      ? (amount / base).toLocaleString("es-AR", {
          style: "percent",
          maximumFractionDigits: 1,
        })
      : "—";
  const [order, setOrder] = useState("sales");
  const result = (r) => r.revenue - r.cost - r.waste - r.fees;
  return (
    <section className="pan-panel pan-panel-body space-y-4">
      <h3 className="pan-section-title">Rentabilidad por producto</h3>
      <div className="flex flex-wrap gap-3">
        <label className="text-sm">
          Desde
          <Input
            type="date"
            value={from}
            max={to}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="text-sm">
          Hasta
          <Input
            type="date"
            value={to}
            min={from}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Ventas netas", currency(netSales)],
          ["Resultado estimado", incomplete ? "Incompleto" : currency(profit)],
          ["Margen estimado", incomplete ? "—" : percent(profit, netSales)],
        ].map(([title, value]) => (
          <div className="rounded-lg border bg-muted/40 p-3" key={title}>
            <p className="text-xs text-muted-foreground">{title}</p>
            <strong className="text-xl">{value}</strong>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Resultado después de costos, mermas y comisiones, sin gastos fijos.{" "}
        {incomplete > 0 &&
          "Productos con costos o comisiones pendientes: " + incomplete}
      </p>
      <label className="block text-sm">
        Ordenar por{" "}
        <select
          className="rounded-md border bg-background p-2"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
        >
          <option value="sales">Ventas netas</option>
          <option value="best">Mayor resultado</option>
          <option value="worst">Menor resultado</option>
        </select>
      </label>
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer">
          Comisiones estimadas por medio de pago
        </summary>
        <form
          key={JSON.stringify(rates)}
          className="mt-3 grid items-end gap-2 sm:grid-cols-3 xl:grid-cols-6"
          onSubmit={(event) => {
            event.preventDefault();
            const feeRates = Object.fromEntries(
              [...new FormData(event.currentTarget)]
                .filter(([, value]) => value !== "")
                .map(([method, value]) => [method, Number(value)]),
            );
            run(async () => {
              await request("/pricing", { paymentFeeRates: feeRates });
              await refresh();
              notify("Comisiones guardadas.");
            });
          }}
        >
          {methods.map((method) => (
            <label key={method} className="text-sm">
              {method} (%)
              <Input
                name={method}
                type="number"
                min="0"
                max="100"
                step=".01"
                defaultValue={rates[method]}
              />
            </label>
          ))}
          <Button type="submit" disabled={busy}>
            Guardar tasas
          </Button>
        </form>
      </details>
      <p className="text-xs text-muted-foreground">
        Importes finales con impuestos incluidos. Los registros anteriores sin
        costo histórico usan el costo actual o el estimado de la receta. Las
        comisiones se estiman con las tasas cargadas.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm [&_td]:p-2 [&_th]:p-2 [&_tr]:border-b">
          <thead>
            <tr>
              {[
                "Producto",
                "Ventas netas",
                "Costo vendido",
                "Mermas",
                "Comisiones",
                "Resultado",
                "Margen",
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows.values()]
              .sort((a, b) =>
                order === "sales"
                  ? b.revenue - a.revenue
                  : Number(!!(a.missing || a.missingFee)) -
                      Number(!!(b.missing || b.missingFee)) ||
                    (order === "best"
                      ? result(b) - result(a)
                      : result(a) - result(b)),
              )
              .map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.name}
                    {row.estimated && (
                      <small className="block text-muted-foreground">
                        Costo estimado
                      </small>
                    )}
                  </td>
                  <td>{currency(row.revenue)}</td>
                  <td>{currency(row.cost)}</td>
                  <td>{currency(row.waste)}</td>
                  <td>{currency(row.fees)}</td>
                  <td>
                    {row.missing
                      ? "Faltan costos"
                      : row.missingFee
                        ? "Faltan comisiones"
                        : currency(
                            row.revenue - row.cost - row.waste - row.fees,
                          )}
                  </td>
                  <td>
                    {row.missing || row.missingFee
                      ? "—"
                      : percent(result(row), row.revenue)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {!rows.size && (
          <p className="py-3 text-sm text-muted-foreground">
            Sin operaciones para ese período.
          </p>
        )}
      </div>
    </section>
  );
}
