import { NativeSelect } from "@/components/ui/native-select";
import { shadcnThemes } from "@/lib/shadcn-themes";
import { Label } from "@/components/ui/label";
import { useState, useSyncExternalStore } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getColor,
  setColor,
  getPalette,
  setPalette,
  subscribeTheme,
} from "@/lib/theme";
import { defaultColor, contrast } from "@/lib/colors";
const presets = [
  ["Verde", defaultColor],
  ["Azul", "#2563eb"],
  ["Violeta", "#7c3aed"],
  ["Rosa", "#be185d"],
  ["Ámbar", "#b45309"],
  ["Grafito", "#475569"],
];
export default function ColorSettings() {
  const color = useSyncExternalStore(subscribeTheme, getColor);
  const palette = useSyncExternalStore(subscribeTheme, getPalette);
  const [draft, setDraft] = useState(null);
  const invalid = draft !== null && !/^#[0-9a-f]{6}$/i.test(draft);
  return (
    <div className="space-y-4 border-t border-border pt-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="pan-section-title">Color de la app</h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Personalizá botones, resaltados y fondos. El contraste se adapta al
            tema.
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setColor(defaultColor);
            setDraft(null);
          }}
        >
          <RotateCcw size={14} />
          Restablecer verde
        </Button>
      </div>
      <Label className="block max-w-64 space-y-1">
        <span>Paleta de shadcn</span>
        <NativeSelect
          value={palette}
          onChange={(event) => {
            setPalette(event.target.value);
            setDraft(null);
          }}
        >
          <option value="">Color personalizado de Dulce Ana</option>
          {shadcnThemes.map(({ name, title }) => (
            <option key={name} value={name}>
              {title}
            </option>
          ))}
        </NativeSelect>
      </Label>
      <div
        role="group"
        aria-label="Colores predefinidos"
        className="grid grid-cols-3 gap-2 sm:grid-cols-6"
      >
        {presets.map(([name, value]) => (
          <Button
            key={value}
            variant="outline"
            aria-pressed={!palette && color === value}
            onClick={() => {
              setColor(value);
              setDraft(null);
            }}
            className={`h-auto flex-col gap-2 py-3 ${!palette && color === value ? "border-primary bg-primary/5" : ""}`}
          >
            <span
              className="grid size-7 place-items-center rounded-full"
              style={{
                backgroundColor: value,
                color:
                  contrast(value, "#ffffff") >= 4.5 ? "#ffffff" : "#101114",
              }}
            >
              {!palette && color === value && <Check size={15} />}
            </span>
            <span className="text-xs">{name}</span>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Label className="space-y-1 text-xs font-medium">
          <span className="block">Color personalizado</span>
          <Input
            aria-label="Elegir color personalizado"
            type="color"
            value={color}
            onChange={(e) => {
              setColor(e.target.value);
              setDraft(null);
            }}
            className="h-9 w-16 cursor-pointer rounded-md border border-input bg-background p-1 focus-visible:outline-2 focus-visible:outline-ring"
          />
        </Label>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!invalid) {
              setColor(draft ?? color);
              setDraft(null);
            }
          }}
        >
          <Label className="space-y-1 text-xs font-medium">
            <span className="block">Código hexadecimal</span>
            <Input
              aria-invalid={invalid}
              aria-describedby={invalid ? "color-error" : undefined}
              value={draft ?? color}
              onChange={(e) => setDraft(e.target.value)}
              pattern="#[0-9A-Fa-f]{6}"
              maxLength={7}
              className="w-28 font-mono"
            />
          </Label>
          <Button type="submit" variant="outline" disabled={invalid}>
            Aplicar
          </Button>
        </form>
      </div>
      {invalid && (
        <p id="color-error" role="alert" className="text-xs text-destructive">
          Usá # y seis caracteres, por ejemplo #2563eb.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Los colores se guardan automáticamente en este dispositivo. Los avisos
        de error conservan su color de advertencia.
      </p>
    </div>
  );
}
