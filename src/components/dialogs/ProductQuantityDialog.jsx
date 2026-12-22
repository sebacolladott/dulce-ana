import { Check } from "lucide-react";
import { DialogTitle } from "@/components/ui/dialog";
import { useApp } from "@/app/AppContext";
import { Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { currency } from "@/lib/display";
import { unitInfo } from "@catalog";

export default function ProductQuantityDialog() {
  const { modal, add, setLineQuantity, setModal } = useApp();
  const { item, quantity } = modal;
  const { symbol, step } = unitInfo(item.unit);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const value = Number(new FormData(event.currentTarget).get("quantity"));
        const saved =
          quantity === undefined
            ? add(item, value)
            : setLineQuantity(item.id, value);
        if (saved) setModal(null);
      }}
    >
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        {item.name}
      </DialogTitle>
      <p className="mb-3 text-sm text-muted-foreground">
        {currency(item.price)} / {symbol}
      </p>
      <Field label={`Cantidad (${symbol})`}>
        <Input
          name="quantity"
          type="number"
          inputMode="decimal"
          required
          min={step}
          max={100000}
          step={step}
          defaultValue={quantity}
        />
      </Field>
      <Button className="ml-auto flex" data-primary-action type="submit">
        <Check aria-hidden="true" /> {quantity === undefined ? "Agregar a la venta" : "Actualizar cantidad"}
      </Button>
    </form>
  );
}
