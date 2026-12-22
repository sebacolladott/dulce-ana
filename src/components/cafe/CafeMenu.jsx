import { AmountInput } from "@/components/ui/amount-input";
import FilteredList from "@/components/FilteredList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import { useApp } from "@/app/AppContext";
import { currency } from "@/lib/display";
import { uuid } from "@/lib/uuid";
import { panel, useCafeAction } from "./shared";
export default function CafeMenu() {
  const { data, busy, setModal } = useApp(),
    act = useCafeAction();
  const menu = new Map(data.cafe.menu.map((item) => [item.id, item]));
  const menuItem = (id) =>
    menu.get(id) || { id, station: "bar", available: true };
  return (
    <div className="space-y-4">
      <section className={panel}>
        <div className="flex justify-between gap-3">
          <h2 className="text-lg font-semibold">Carta de cafetería</h2>
          <Button onClick={() => setModal({ kind: "product" })}>
            Nuevo producto
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Usa el catálogo del punto de venta. Elegí qué se ofrece y a qué sector
          llega su comanda.
        </p>
        <FilteredList
          items={data.products}
          search="Buscar en la carta"
          fields={(p) => [p.name, p.sku, p.barcode, p.category]}
          facets={[
            {
              label: "Todos los sectores",
              get: (p) => menuItem(p.id).station,
              options: [
                ["bar", "Barra"],
                ["kitchen", "Cocina"],
              ],
            },
            {
              label: "Toda la disponibilidad",
              get: (p) => menuItem(p.id).available,
              options: [
                ["true", "Disponibles"],
                ["false", "No disponibles"],
              ],
            },
          ]}
        >
          {(results) => (
            <div className="space-y-2">
              {results.map((p) => {
                const item = menuItem(p.id);
                return (
                  <div
                    key={p.id}
                    className="grid items-center gap-2 border-b border-border py-3 sm:grid-cols-[minmax(0,1fr)_120px_140px]"
                  >
                    <div>
                      <strong>{p.name}</strong>
                      <p className="text-xs text-muted-foreground">
                        {p.category} · {currency(p.price)}
                      </p>
                    </div>
                    <NativeSelect
                      aria-label={`Sector de ${p.name}`}
                      value={item.station}
                      disabled={busy}
                      onChange={(e) =>
                        act("/cafe/menu", { ...item, station: e.target.value })
                      }
                    >
                      <option value="bar">Barra</option>
                      <option value="kitchen">Cocina</option>
                    </NativeSelect>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        act("/cafe/menu", {
                          ...item,
                          available: !item.available,
                        })
                      }
                    >
                      {item.available ? "Disponible" : "No disponible"}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </FilteredList>
      </section>
      <section className={panel}>
        <h3 className="font-semibold">Adicionales y variantes</h3>
        <p className="text-xs text-muted-foreground">
          Ej.: leche vegetal, tamaño grande, extra de café. Se suman al precio y
          usan el IVA del producto. No tienen stock independiente.
        </p>
        <form
          className="grid items-end gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              v = Object.fromEntries(new FormData(form));
            act(
              "/cafe/extras",
              {
                id: uuid(),
                name: v.name,
                price: Math.round(Number(v.price) * 100),
              },
              () => form.reset(),
            );
          }}
        >
          <Field label="Nombre del adicional">
            <Input name="name" required />
          </Field>
          <Field label="Precio adicional (ARS)">
            <AmountInput
              name="price"
              type="number"
              min="0"
              step="0.01"
              defaultValue="0"
              required
            />
          </Field>
          <Button disabled={busy}>Agregar adicional</Button>
        </form>
        <FilteredList
          items={data.cafe.extras}
          search="Buscar adicional"
          fields={(x) => [x.name]}
          facets={[
            {
              label: "Todos los estados",
              get: (x) => x.active,
              options: [
                ["true", "Activos"],
                ["false", "Inactivos"],
              ],
            },
          ]}
        >
          {(results) => (
            <div>
              {results.map((x) => (
                <div
                  key={x.id}
                  className="flex items-center justify-between gap-3 border-b border-border py-2"
                >
                  <span>
                    {x.name} · {currency(x.price)}
                  </span>
                  <Button
                    disabled={busy}
                    variant="outline"
                    onClick={() =>
                      act("/cafe/extras", { ...x, active: !x.active })
                    }
                  >
                    {x.active ? "Desactivar" : "Activar"}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </FilteredList>
      </section>
    </div>
  );
}
