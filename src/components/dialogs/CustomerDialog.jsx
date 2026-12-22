import { Save } from "lucide-react";
import { DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared";
import { conditions } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function CustomerDialog() {
  const { modal, save, busy } = useApp();
  return (
    <>
      <DialogTitle className="pr-10 text-xl font-bold tracking-tight">
        {modal.item ? "Editar cliente" : "Nuevo cliente"}
      </DialogTitle>
      <form
        onSubmit={(e) =>
          save(e, "/customers", (v) => ({
            ...v,
            id: modal.item?.id,
            docType: Number(v.docType),
            vatId: Number(v.vatId),
          }))
        }
        className="min-w-0"
      >
        <Field label="Nombre / Razón social">
          <Input
            name="name"
            required
            defaultValue={modal.item?.name}
            autoFocus
          />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Tipo de documento">
            <NativeSelect
              name="docType"
              defaultValue={modal.item?.docType ?? 80}
            >
              <option value="80">CUIT</option>
              <option value="96">DNI</option>
            </NativeSelect>
          </Field>
          <Field label="Número de documento">
            <Input name="doc" required defaultValue={modal.item?.doc} />
          </Field>
        </div>
        <Field label="Condición fiscal">
          <NativeSelect name="vatId" defaultValue={modal.item?.vatId ?? 5}>
            {Object.entries(conditions).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={modal.item?.email} />
        </Field>
        <Field label="Domicilio">
          <Input name="address" defaultValue={modal.item?.address} />
        </Field>
        <Button
          type="submit"
          disabled={busy}
          className="ml-auto flex"
          data-primary-action
          variant="default"
        >
          <Save aria-hidden="true" /> Guardar cliente
        </Button>
      </form>
    </>
  );
}
