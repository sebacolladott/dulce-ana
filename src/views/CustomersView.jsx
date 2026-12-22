import { IconLabel } from "@/components/IconLabel";
import { IdCard, Landmark, Mail, UserPlus } from "lucide-react";
import { Pencil } from "lucide-react";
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
import { Users } from "lucide-react";
import { Empty } from "@/components/shared";
import { conditions } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function CustomersView() {
  const { data, setModal } = useApp();
  return (
    <section className="min-w-0 overflow-hidden pan-panel">
      <FilteredList
        items={data.customers}
        search="Buscar nombre, documento o email"
        fields={(c) => [c.name, c.doc, c.email]}
        facets={[
          {
            icon: Landmark,
            label: "Todas las condiciones fiscales",
            get: (c) => c.vatId,
            options: Object.entries(conditions),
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
                      Nombre / Razón social
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground"><IconLabel icon={IdCard}>Documento</IconLabel></TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground"><IconLabel icon={Landmark}>Condición fiscal</IconLabel></TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground"><IconLabel icon={Mail}>Email</IconLabel></TableHead>
                    <TableHead className="px-4 py-3 text-xs text-muted-foreground" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        <strong className="font-semibold">{c.name}</strong>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        {c.doc}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        {conditions[c.vatId]}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        {c.email || "—"}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
                        <Button
                          className="h-auto p-0 text-xs text-primary hover:text-primary/80"
                          onClick={() =>
                            setModal({
                              kind: "customer",
                              item: c,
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
              icon={Users}
              title="Cada cliente tiene su lugar"
              description="Guardá sus datos para facturar de forma más rápida."
            >
              <Button
                onClick={() =>
                  setModal({
                    kind: "customer",
                  })
                }
                data-primary-action
                variant="default"
              ><UserPlus aria-hidden="true" /> Agregar primer cliente</Button>
            </Empty>
          )
        }
      </FilteredList>
    </section>
  );
}
