import { ScanBarcode } from "lucide-react";
import {
  findProductCode,
  formatQuantity,
  tracksStock,
  unitInfo,
} from "@catalog";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { NativeSelect } from "@/components/ui/native-select";
import { SearchInput } from "@/components/ui/search-input";
import { Button } from "@/components/ui/button";
import {
  Star,
  Plus,
  CakeSlice,
  Croissant,
  Coffee,
  Wheat,
  Cookie,
  Milk,
  Package,
} from "lucide-react";
import { Empty } from "@/components/shared";
import { currency } from "@/lib/display";
import { useApp } from "@/app/AppContext";
function productIcon(p) {
  const name = (p.name + " " + p.category).toLowerCase();
  if (/medialuna|factura|croissant/.test(name)) return Croissant;
  if (/torta|pastel|porci[oó]n/.test(name)) return CakeSlice;
  if (/caf[eé]|cortado|espresso/.test(name)) return Coffee;
  if (/gallet|alfajor|cookie/.test(name)) return Cookie;
  if (/leche|yogur/.test(name)) return Milk;
  if (/pan|harina/.test(name)) return Wheat;
  return Package;
}
export default function ProductPicker({ pins, save }) {
  const {
    lines,
    search,
    setSearch,
    data,
    products,
    add,
    category,
    setCategory,
    setModal,
    scanCode,
  } = useApp();
  const [favorites, setFavorites] = useState(false);
  const quantities = new Map(lines.map((p) => [p.id, p.qty]));
  const pinned = new Set(pins);
  const [stock, setStock] = useState("");
  const [code, setCode] = useState("");
  const visible = products
    .filter((p) => !favorites || pinned.has("product:" + p.id))
    .filter(
      (p) =>
        data.config.controlStock === false ||
        !stock ||
        (stock === "untracked"
          ? !tracksStock(p, data.config)
          : tracksStock(p, data.config) &&
            (stock === "in" ? p.stock > 0 : p.stock <= 0)),
    );
  return (
    <>
      <form
        className="mb-2 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (scanCode(code)) setCode("");
          else event.currentTarget.elements.code.select();
        }}
      >
        <Input
          name="code"
          value={code}
          maxLength={50}
          required
          data-pos-scan
          aria-label="Escanear código de barras"
          placeholder="Escaneá el código de barras…"
          onChange={(event) => setCode(event.target.value)}
        />
        <Button type="submit" variant="outline">
          <ScanBarcode aria-hidden="true" /> Agregar código
        </Button>
      </form>
      <SearchInput
        shortcut="↵"
        aria-label="Buscar producto"
        placeholder="Buscar producto…"
        value={search}
        onValueChange={setSearch}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            const p =
              findProductCode(data.products, search) ||
              (visible.length === 1 ? visible[0] : null);
            if (p) {
              if (add(p)) setSearch("");
            }
          }
        }}
        data-pos-search
      />
      <div className="my-3 flex flex-wrap gap-2 [&>button]:text-xs">
        <Button
          variant={favorites ? "default" : "outline"}
          aria-pressed={favorites}
          onClick={() => {
            setFavorites(true);
            setCategory("Todos");
          }}
        >
          <Star /> Favoritos
        </Button>
        {Array.from(
          new Set(["Todos", ...data.products.map((p) => p.category)]),
        ).map((c) => (
          <Button
            key={c}
            onClick={() => {
              setFavorites(false);
              setCategory(c);
            }}
            aria-pressed={!favorites && category === c}
            variant={!favorites && category === c ? "default" : "outline"}
          >
            {c}
          </Button>
        ))}
      </div>
      {data.config.controlStock !== false && (
        <div className="mb-3 w-fit">
          <NativeSelect
            aria-label="Disponibilidad de stock"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
          >
            <option value="">Todo el stock</option>
            <option value="in">Con stock</option>
            <option value="out">Sin existencias</option>
            <option value="untracked">Sin control de stock</option>
          </NativeSelect>
        </div>
      )}
      {visible.length ? (
        <div className="pan-products">
          {visible.map((p) => {
            const key = "product:" + p.id;
            const favorite = pinned.has(key);
            const Icon = productIcon(p);
            const tracked = tracksStock(p, data.config);
            const qty = quantities.get(p.id) ?? 0;
            const empty = tracked && p.stock <= 0;
            return (
              <article
                key={p.id}
                className="pan-product"
                data-selected={qty > 0}
              >
                <button
                  className="pan-product-add"
                  type="button"
                  aria-label={"Agregar " + p.name + " · " + currency(p.price)}
                  onClick={() => add(p)}
                  disabled={empty}
                >
                  <span className="flex items-center gap-2 pr-9 text-xs text-muted-foreground">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                      <Icon size={20} />
                    </span>
                    <span className="truncate">{p.category}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{p.sku}</span>
                  <strong className="font-heading text-base leading-tight">
                    {p.name}
                  </strong>
                  <span className="mt-auto pt-1 font-bold text-primary tabular-nums">
                    {currency(p.price)}{" "}
                    <small className="font-normal text-muted-foreground">
                      / {unitInfo(p.unit).symbol}
                    </small>
                  </span>
                  <span className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    <span
                      className={
                        empty
                          ? "text-destructive"
                          : tracked && p.stock <= 5
                            ? "font-semibold text-amber-800 dark:text-amber-300"
                            : "text-muted-foreground"
                      }
                    >
                      {empty
                        ? "Agotado"
                        : tracked
                          ? formatQuantity(p.stock, p.unit) + " en stock"
                          : "Sin control de stock"}
                    </span>
                    {!empty && (
                      <span className="inline-flex min-h-7 items-center gap-1 rounded-lg bg-primary px-1.5 text-primary-foreground">
                        {qty > 0 && formatQuantity(qty, p.unit)}
                        <Plus size={16} />
                      </span>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  className="pan-favorite"
                  aria-label={
                    (favorite ? "Quitar de favoritos: " : "Fijar favorito: ") +
                    p.name
                  }
                  aria-pressed={favorite}
                  onClick={() =>
                    save(
                      favorite ? pins.filter((k) => k !== key) : [...pins, key],
                    )
                  }
                >
                  <Star size={19} fill={favorite ? "currentColor" : "none"} />
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="min-w-0 overflow-hidden pan-panel">
          <Empty
            title={
              data.products.length
                ? "Sin coincidencias"
                : "Tu primera venta empieza acá"
            }
            description={
              data.products.length
                ? favorites
                  ? "Marcá la estrella de un producto en Todos o revisá los filtros."
                  : "Probá con otros filtros."
                : "Agregá productos para tener tu catálogo listo."
            }
          >
            {data.products.length ? (
              <Button
                variant="outline"
                onClick={() => {
                  setFavorites(false);
                  setCategory("Todos");
                  setSearch("");
                  setStock("");
                }}
              >
                Limpiar filtros
              </Button>
            ) : (
              <Button
                onClick={() =>
                  setModal({
                    kind: "product",
                  })
                }
                data-primary-action
                variant="default"
              >
                <Plus size={16} />
                Agregar producto
              </Button>
            )}
          </Empty>
        </section>
      )}
    </>
  );
}
