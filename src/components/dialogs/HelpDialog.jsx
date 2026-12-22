import { DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { useApp } from "@/app/AppContext";
export default function HelpDialog() {
  const { setModal, go } = useApp();
  return (
    <>
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        Empezá con pan.
      </DialogTitle>
      <ol className="my-4 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
        <li>Completá los datos fiscales en Configuración.</li>
        <li>Cargá tus productos y clientes.</li>
        <li>Abrí la caja con el saldo inicial.</li>
        <li>Registrá una venta desde Punto de venta.</li>
        <li>Para facturar, configurá los certificados y probá la conexión.</li>
      </ol>
      <p className="my-3 rounded-lg border border-border bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">
        Esta versión soporta bienes en pesos, cantidades enteras y facturas A, B
        y C. Incluye QR y notas de crédito totales. Servicios y regímenes
        especiales no soportados.
      </p>
      <Button
        onClick={() => {
          setModal(null);
          go("settings");
        }}
        data-primary-action
        variant="default"
      >
        Ir a configuración <ArrowRight size={16} />
      </Button>
    </>
  );
}
