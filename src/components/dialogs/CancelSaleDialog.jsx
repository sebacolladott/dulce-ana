import { ArrowLeft, Trash2 } from "lucide-react";
import { DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useApp } from "@/app/AppContext";
export default function CancelSaleDialog() {
  const { setModal, setCart, setDiscount, newKey, notify } = useApp();
  return (
    <>
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        ¿Cancelar esta venta?
      </DialogTitle>
      <p className="text-xs text-muted-foreground">
        Se vaciará la venta en curso. No modifica ventas ya registradas.
      </p>
      <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
        <Button onClick={() => setModal(null)} variant="outline">
          <ArrowLeft aria-hidden="true" /> Seguir vendiendo
        </Button>
        <Button
          onClick={() => {
            setCart([]);
            setDiscount(0);
            newKey();
            setModal(null);
            notify("Venta en curso descartada.");
          }}
          data-primary-action
          variant="destructive"
        >
          <Trash2 aria-hidden="true" /> Cancelar venta actual
        </Button>
      </div>
    </>
  );
}
