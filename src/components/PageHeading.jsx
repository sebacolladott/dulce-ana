import { nav } from "@/lib/display";
import { can } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Plus, Download } from "lucide-react";
import { useApp } from "@/app/AppContext";
export default function PageHeading() {
  const { data, page, go, setModal, backup, canOpenPage } = useApp();
  const PageIcon = nav.find(([id]) => id === page)?.[2];
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4 [&_p]:mt-1.5 [&_p]:text-sm [&_p]:text-muted-foreground">
      <div>
        <h1 className="flex items-center gap-2.5 font-heading text-2xl font-bold tracking-tight">
          {PageIcon && (
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-primary">
              <PageIcon size={18} aria-hidden="true" />
            </span>
          )}
          {
            {
              overview: "Tu negocio, de un vistazo",
              pos: "Punto de venta",
              invoices: "Comprobantes",
              products: "Productos",
              customers: "Clientes",
              cash: "Control de caja",
              settings: "Configuración",
              cafe: "Cafetería",
              operations: "Operaciones del negocio",
              accounts: "Cuentas corrientes",
            }[page]
          }
        </h1>
        <p>
          {
            {
              overview: "Cada venta cuenta. Acá tenés el pulso de tu día.",
              pos: "F2 Ingresar · F4 Cliente · F9 Cobrar · Alt+1…8 Secciones",
              invoices: "Consultá tus ventas y el estado de cada factura.",
              products: "Tu catálogo, precios y stock siempre a mano.",
              customers: "Conocé a quienes eligen tu negocio.",
              cash: "Abrí, controlá y cerrá tu jornada.",
              operations: "Compras, stock, producción, costos y etiquetas.",
              accounts: "Consultá saldos y registrá pagos de clientes.",
              cafe: "Mesas, pedidos, barra y cocina. Alt+8 para abrir este módulo.",
              settings:
                "Los datos y conexiones que hacen funcionar tu negocio.",
            }[page]
          }
        </p>
      </div>
      <div className="flex items-center gap-3">
        {page === "overview" && (
          <>
            <span className="hidden text-xs text-muted-foreground xl:block">
              {new Date().toLocaleDateString("es-AR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
            {canOpenPage("pos") && (
              <Button onClick={() => go("pos")} data-primary-action>
                <Plus size={17} />
                Nueva venta
              </Button>
            )}
          </>
        )}
        {page === "products" && (
          <Button
            onClick={() =>
              setModal({
                kind: "product",
              })
            }
            data-primary-action
            variant="default"
          >
            <Plus size={17} />
            Nuevo producto
          </Button>
        )}
        {page === "customers" && (
          <Button
            onClick={() =>
              setModal({
                kind: "customer",
              })
            }
            data-primary-action
            variant="default"
          >
            <Plus size={17} />
            Nuevo cliente
          </Button>
        )}
        {page === "invoices" && can(data, "admin") && (
          <Button onClick={backup} variant="outline">
            <Download size={16} />
            Exportar
          </Button>
        )}
      </div>
    </div>
  );
}
