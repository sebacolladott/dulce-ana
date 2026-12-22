import { DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useApp } from "@/app/AppContext";

export default function RecoverSaleDialog() {
  const { busy, saleSubmission, retryCheckout } = useApp();
  return (
    <>
      <DialogTitle>Recuperar cobro</DialogTitle>
      <p className="text-sm text-muted-foreground">
        Dulce Ana guardó la operación original. Consultá el resultado con el mismo
        identificador para recuperar el comprobante o completar el cobro.
      </p>
      <Button disabled={busy || !saleSubmission} onClick={retryCheckout}>
        {busy ? "Consultando…" : "Recuperar operación"}
      </Button>
    </>
  );
}
