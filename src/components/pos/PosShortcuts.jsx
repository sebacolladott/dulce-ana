import { useState } from "react";
import { Bolt, PackagePlus, Tags } from "lucide-react";
import { useApp } from "@/app/AppContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { can } from "@/lib/permissions";
import { request } from "@/lib/api";
import { uuid } from "@/lib/uuid";
import { unitInfo } from "@catalog";

export default function PosShortcuts({ pins, save }) {
  const { data, add, addCombo, run, refresh, notify, busy } = useApp();
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState("");
  const rules = data.config.promotions ?? [];
  const shortcuts = new Map([
    ...data.products.map((product) => [
      `product:${product.id}`,
      { name: product.name, add: () => add(product) },
    ]),
    ...rules
      .filter((rule) => rule.enabled !== false)
      .map((rule) => [
        `promo:${rule.id}`,
        { name: rule.name, add: () => addCombo(rule) },
      ]),
  ]);
  const visible = pins.filter((key) => shortcuts.has(key));
  const popular = new Map();
  for (const sale of data.sales) {
    if (
      !["internal", "authorized"].includes(sale.status) ||
      sale.environment === "homologation" ||
      sale.total <= 0
    )
      continue;
    for (const line of sale.lines ?? [])
      popular.set(line.id, (popular.get(line.id) ?? 0) + line.qty);
  }
  const suggested = [...popular]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => `product:${id}`)
    .filter((key) => shortcuts.has(key))
    .slice(0, 6);

  return (
    <section className="mb-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Bolt className="size-4" />{" "}
          {visible.length
            ? "Mis accesos"
            : suggested.length
              ? "Más vendidos"
              : "Accesos rápidos"}
        </h2>
        <Button
          variant="outline"
          onClick={() => setEditing(!editing)}
          aria-expanded={editing}
        >
          Personalizar
        </Button>
      </div>
      <div className="pan-pins">
        {(visible.length ? visible : suggested).map((key) => (
          <div key={key} className="grid gap-1">
            <Button
              variant="secondary"
              className="h-auto min-h-11 whitespace-normal border border-border px-3"
              disabled={busy}
              onClick={() => shortcuts.get(key).add()}
            >
              {shortcuts.get(key).name}
            </Button>
            {editing && visible.includes(key) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => save(visible.filter((pin) => pin !== key))}
              >
                Quitar acceso
              </Button>
            )}
          </div>
        ))}
      </div>
      {editing && (
        <div className="flex flex-wrap gap-2">
          <NativeSelect
            aria-label="Producto o promoción"
            value={choice}
            onChange={(event) => setChoice(event.target.value)}
          >
            <option value="">Producto o promoción</option>
            {[...shortcuts]
              .filter(([key]) => !visible.includes(key))
              .map(([key, item]) => (
                <option key={key} value={key}>
                  {item.name}
                </option>
              ))}
          </NativeSelect>
          <Button
            disabled={
              !shortcuts.has(choice) ||
              visible.includes(choice) ||
              visible.length >= 24
            }
            onClick={() => {
              save([...visible, choice]);
              setChoice("");
            }}
          >
            <PackagePlus aria-hidden="true" /> Fijar
          </Button>
        </div>
      )}
      {editing && can(data, "admin") && (
        <PromotionEditor
          products={data.products}
          rules={rules}
          busy={busy}
          save={async (promotions) => {
            let saved = false;
            await run(async () => {
              await request("/pricing", { promotions });
              await refresh();
              notify("Promociones guardadas.");
              saved = true;
            });
            return saved;
          }}
        />
      )}
    </section>
  );
}

function PromotionEditor({ products, rules, busy, save }) {
  const [lines, setLines] = useState([{ key: "first", id: "", qty: 1 }]);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const rule = {
      id: uuid(),
      name: values.get("name").trim(),
      items: lines.map(({ id, qty }) => ({ id, qty: Number(qty) })),
      ...(values.get("kind") === "percent"
        ? { percent: Number(values.get("value")) }
        : { price: Math.round(Number(values.get("value")) * 100) }),
      start: values.get("start"),
      end: values.get("end"),
    };
    if (await save([...rules, rule])) {
      form.reset();
      setLines([{ key: "first", id: "", qty: 1 }]);
    }
  }
  return (
    <details className="space-y-3 rounded-lg border p-3">
      <summary className="cursor-pointer font-medium">
        <Tags className="mr-2 inline size-4" /> Promociones de mostrador
      </summary>
      <ul className="space-y-2">
        {rules.map((rule) => (
          <li key={rule.id} className="flex items-center justify-between gap-2">
            <span>
              {rule.name} {rule.start && `· ${rule.start}–${rule.end}`}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                save(
                  rules.map((item) =>
                    item.id === rule.id
                      ? { ...item, enabled: item.enabled === false }
                      : item,
                  ),
                )
              }
            >
              {rule.enabled === false ? "Activar" : "Desactivar"}
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="grid gap-2">
        <Input
          name="name"
          required
          maxLength={120}
          aria-label="Nombre de la promoción"
          placeholder="Nombre de la promoción"
        />
        {lines.map((line) => (
          <div key={line.key} className="flex flex-wrap gap-2">
            <NativeSelect
              required
              value={line.id}
              aria-label="Producto de la promoción"
              onChange={(event) =>
                setLines(
                  lines.map((item) =>
                    item.key === line.key
                      ? { ...item, id: event.target.value }
                      : item,
                  ),
                )
              }
            >
              <option value="">Elegí un producto</option>
              {products
                .filter(
                  (product) =>
                    !lines.some(
                      (item) => item.key !== line.key && item.id === product.id,
                    ),
                )
                .map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
            </NativeSelect>
            <Input
              className="w-28"
              type="number"
              required
              aria-label="Cantidad mínima"
              value={line.qty}
              min={
                unitInfo(
                  products.find((product) => product.id === line.id)?.unit,
                ).step
              }
              step={
                unitInfo(
                  products.find((product) => product.id === line.id)?.unit,
                ).step
              }
              onChange={(event) =>
                setLines(
                  lines.map((item) =>
                    item.key === line.key
                      ? { ...item, qty: event.target.value }
                      : item,
                  ),
                )
              }
            />
            {lines.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  setLines(lines.filter((item) => item.key !== line.key))
                }
              >
                Quitar
              </Button>
            )}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={lines.length >= 20}
          onClick={() => setLines([...lines, { key: uuid(), id: "", qty: 1 }])}
        >
          Agregar producto al combo
        </Button>
        <div className="grid gap-2 sm:grid-cols-2">
          <NativeSelect name="kind" aria-label="Tipo de promoción">
            <option value="fixed">Precio final en pesos</option>
            <option value="percent">Descuento porcentual</option>
          </NativeSelect>
          <Input
            name="value"
            aria-label="Valor de la promoción"
            type="number"
            min=".01"
            step=".01"
            required
          />
          <label className="text-sm">
            Desde (opcional)
            <Input name="start" type="time" />
          </label>
          <label className="text-sm">
            Hasta (opcional)
            <Input name="end" type="time" />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Se aplica la primera promoción compatible por producto. El descuento
          manual reemplaza las promociones.
        </p>
        <Button type="submit" disabled={busy}>
          Crear promoción
        </Button>
      </form>
    </details>
  );
}
