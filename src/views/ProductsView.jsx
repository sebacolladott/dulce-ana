import { IconLabel } from "@/components/IconLabel";
import { Boxes, PackagePlus, ScanBarcode, Tag } from "lucide-react";
import { Pencil } from "lucide-react";
import { formatQuantity, tracksStock, unitInfo } from "@catalog";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import FilteredList from "@/components/FilteredList";
import { Badge, Empty } from "@/components/shared";
import { currency } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function ProductsView() {
  const { data, setModal } = useApp();
  return (
    <section className="min-w-0 overflow-hidden pan-panel">
      <FilteredList
        items={data.products}
        search="Buscar nombre o código"
        fields={(p) => [p.name, p.sku, p.barcode, p.category]}
        facets={[
          {
            icon: Tag,
            label: "Todas las categorías",
            get: (p) => p.category,
            options: [
              ...new Set(data.products.map((p) => p.category).filter(Boolean)),
            ]
              .sort()
              .map((category) => [category, category]),
          },
          {
            icon: Boxes,
            label: "Todo el stock",
            get: (p) =>
              !tracksStock(p, data.config)
                ? "untracked"
                : p.stock <= 0
                  ? "none"
                  : p.stock <= 5
                    ? "low"
                    : "available",
            options: [
              ["none", "Sin existencias"],
              ["untracked", "Sin control de stock"],
              ["low", "Stock bajo (hasta 5)"],
              ["available", "Stock mayor a 5"],
            ],
          },
        ]}
      >
        {(results) =>
          results.length ? (
            <div className="overflow-x-auto">
              <Table className="whitespace-nowrap">
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground">
                      Producto
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground"><IconLabel icon={ScanBarcode}>Código</IconLabel></TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground">
                      Categoría
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground">
                      IVA
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground"><IconLabel icon={Boxes}>Stock</IconLabel></TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground text-right font-semibold tabular-nums"><IconLabel icon={Tag}>Precio final</IconLabel></TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        <strong className="font-semibold">{p.name}</strong>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        {p.sku}
                        {p.barcode && p.barcode !== p.sku && (
                          <small>{p.barcode}</small>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        {p.category}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        {p.vat}%
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        <Badge status={p.stock <= 5 ? "pending" : "authorized"}>
                          {tracksStock(p, data.config)
                            ? formatQuantity(p.stock, p.unit)
                            : "Sin control de stock"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground text-right font-semibold tabular-nums">
                        {currency(p.price)} / {unitInfo(p.unit).symbol}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        <Button
                          className="h-auto p-0 text-xs text-primary hover:text-primary/80"
                          onClick={() =>
                            setModal({
                              kind: "product",
                              item: p,
                            })
                          }
                          variant="ghost"
                        >
                          <Pencil aria-hidden="true" /> Editar
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <Empty
              title="Un catálogo a tu medida"
              description="Cargá tus productos con precio, categoría, IVA y stock."
            >
              <Button
                onClick={() =>
                  setModal({
                    kind: "product",
                  })
                }
                data-primary-action
                variant="default"
              ><PackagePlus aria-hidden="true" /> Agregar primer producto</Button>
            </Empty>
          )
        }
      </FilteredList>
    </section>
  );
}
