import { Save } from "lucide-react";
import { useState } from "react";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Download } from "lucide-react";
import { Field } from "@/components/shared";
import { useApp } from "@/app/AppContext";
export default function BusinessSettings() {
  const { data, save, busy, backup } = useApp();
  return (
    <>
      <section className="min-w-0 overflow-hidden pan-panel">
        <form
          className="pan-panel-body min-w-0"
          key={JSON.stringify(data.config)}
          onSubmit={(e) =>
            save(e, "/config", (v) => ({
              ...v,
              pos: Number(v.pos),
              simpleTaxesOnly: v.simpleTaxesOnly === "on",
              controlStock: v.controlStock === "on",
            }))
          }
        >
          <h3 className="pan-section-title mb-4">Información comercial</h3>
          <Label className="mb-4 flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3 text-sm">
            <Switch
              name="controlStock"
              value="on"

              defaultChecked={data.config.controlStock !== false}
            />
            <span>
              <strong className="block">Controlar stock al vender</strong>
              <span className="text-xs text-muted-foreground">
                Activado: exige existencias y descuenta unidades. Desactivado:
                permite vender sin stock y no modifica el inventario.
              </span>
            </span>
          </Label>
          <Field label="Nombre / Razón social">
            <Input name="name" defaultValue={data.config.name} required />
          </Field>
          <Field label="CUIT">
            <Input
              name="cuit"
              inputMode="numeric"
              defaultValue={data.config.cuit}
              placeholder="11 dígitos"
            />
          </Field>
          <Field label="Domicilio comercial">
            <Input name="address" defaultValue={data.config.address} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Ingresos Brutos / condición">
              <Input
                name="grossIncome"
                defaultValue={data.config.grossIncome || ""}
                placeholder="Número o No contribuyente"
              />
            </Field>
            <Field label="Inicio de actividades">
              <StartDatePicker defaultValue={data.config.startDate || ""} />
            </Field>
          </div>
          <Label className="my-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Checkbox
              name="simpleTaxesOnly"
              value="on"

              defaultChecked={!!data.config.simpleTaxesOnly}
            />
            Mi operatoria solo requiere IVA, sin impuestos internos,
            percepciones ni regímenes especiales.
          </Label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Condición fiscal">
              <NativeSelect name="regime" defaultValue={data.config.regime}>
                <option value="monotributo">Monotributista</option>
                <option value="responsable">Responsable inscripto</option>
                <option value="exento">IVA exento</option>
              </NativeSelect>
            </Field>
            <Field label="Punto de venta ARCA">
              <Input
                name="pos"
                type="number"
                min="1"
                max="99998"
                required
                defaultValue={data.config.pos}
              />
            </Field>
          </div>
          <div className="settings-actions">
            <Button disabled={busy} data-primary-action variant="default">
              <Save aria-hidden="true" /> Guardar configuración
            </Button>
          </div>
        </form>
      </section>
      <section className="min-w-0 overflow-hidden pan-panel pan-panel-body space-y-4 [&_h3]:flex [&_h3]:items-center [&_h3]:gap-2 [&_p]:text-xs [&_p]:leading-relaxed [&_p]:text-muted-foreground">
        <h3 className="pan-section-title">Exportación de datos</h3>
        <p>
          Exportá productos, clientes, caja y comprobantes a un archivo JSON.
        </p>
        <Button onClick={backup} disabled={busy} variant="outline">
          <Download aria-hidden="true" /> Exportar respaldo
        </Button>
      </section>
    </>
  );
}

function StartDatePicker({ defaultValue, ...props }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <>
      <DatePicker
        label="Inicio de actividades"
        value={value}
        onValueChange={setValue}
        allowClear
        calendarProps={{
          captionLayout: "dropdown",
          startMonth: new Date(1900, 0),
          endMonth: new Date(),
        }}
        {...props}
      />
      <input type="hidden" name="startDate" value={value} />
    </>
  );
}
