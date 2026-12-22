import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  customTicketBlockIds,
  defaultTicketLayout,
  ticketBlocks,
  ticketFonts,
} from "../../../backend/ticket-layout";
import { Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

export default function InternalLayoutEditor({ draft, onChange }) {
  const [selected, setSelected] = useState("document");
  const layout = draft.layout;
  if (!layout) {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setSelected("document");
          onChange(defaultTicketLayout(draft));
        }}
      >
        Personalizar bloques y estilo
      </Button>
    );
  }

  const index = layout.blocks.findIndex(({ id }) => id === selected);
  const block = layout.blocks[index];
  const custom = customTicketBlockIds.includes(selected);
  const nextText = customTicketBlockIds.find(
    (id) => !layout.blocks.some((item) => item.id === id),
  );
  const changeLayout = (key, value) => onChange({ ...layout, [key]: value });
  function changeBlock(key, value) {
    changeLayout(
      "blocks",
      layout.blocks.map((item) =>
        item.id === selected ? { ...item, [key]: value } : item,
      ),
    );
  }
  function move(delta) {
    const position = index + delta;
    if (position < 0 || position >= layout.blocks.length) return;
    const blocks = [...layout.blocks];
    [blocks[index], blocks[position]] = [blocks[position], blocks[index]];
    changeLayout("blocks", blocks);
  }

  return (
    <section className="mt-4 space-y-3 rounded-lg border bg-muted/25 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="pan-section-title">Bloques y estilo</h4>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onChange(undefined)}
        >
          <RotateCcw aria-hidden="true" /> Volver al diseño original
        </Button>
      </div>
      <div className="grid gap-x-3 sm:grid-cols-3">
        <Field label="Tipografía">
          <NativeSelect
            value={layout.font}
            onChange={(e) => changeLayout("font", e.target.value)}
          >
            {Object.entries(ticketFonts).map(([id, font]) => (
              <option key={id} value={id}>
                {font.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Margen (mm)">
          <NativeSelect
            value={layout.padding}
            onChange={(e) => changeLayout("padding", Number(e.target.value))}
          >
            {[2, 3, 4, 5, 6, 7, 8].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Espacio entre bloques">
          <NativeSelect
            value={layout.spacing}
            onChange={(e) => changeLayout("spacing", Number(e.target.value))}
          >
            {[0, 2, 4, 6, 8, 10, 12, 14, 16].map((value) => (
              <option key={value} value={value}>
                {value} px
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <div className="flex items-end gap-2 border-t pt-3">
        <Field label="Bloque a editar" className="min-w-0 flex-1">
          <NativeSelect
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            {layout.blocks.map(({ id, visible }, i) => (
              <option key={id} value={id}>
                {i + 1}. {ticketBlocks[id] ?? `Texto libre ${id.split("-")[1]}`}
                {visible ? "" : " (oculto)"}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Subir bloque"
          disabled={!index}
          onClick={() => move(-1)}
        >
          <ArrowUp aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Bajar bloque"
          disabled={index === layout.blocks.length - 1}
          onClick={() => move(1)}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!nextText}
          onClick={() => {
            changeLayout("blocks", [
              ...layout.blocks,
              {
                id: nextText,
                body: "",
                label: "",
                visible: true,
                align: "center",
                scale: "normal",
                bold: false,
                separator: false,
              },
            ]);
            setSelected(nextText);
          }}
        >
          <Plus aria-hidden="true" /> Agregar texto libre
        </Button>
        {custom && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              changeLayout(
                "blocks",
                layout.blocks.filter((item) => item.id !== selected),
              );
              setSelected("document");
            }}
          >
            <Trash2 aria-hidden="true" /> Quitar texto libre
          </Button>
        )}
      </div>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Field label="Texto o título del bloque" className="sm:col-span-2">
          <Input
            value={block.label}
            maxLength={80}
            placeholder="Usar texto predeterminado"
            onChange={(e) => changeBlock("label", e.target.value)}
          />
        </Field>
        {custom && (
          <Field label="Texto libre" className="sm:col-span-2">
            <Textarea
              rows={3}
              maxLength={300}
              value={block.body}
              onChange={(e) => changeBlock("body", e.target.value)}
            />
          </Field>
        )}
        <Field label="Alineación">
          <NativeSelect
            value={block.align}
            onChange={(e) => changeBlock("align", e.target.value)}
          >
            <option value="left">Izquierda</option>
            <option value="center">Centro</option>
            <option value="right">Derecha</option>
          </NativeSelect>
        </Field>
        <Field label="Tamaño del bloque">
          <NativeSelect
            value={block.scale}
            onChange={(e) => changeBlock("scale", e.target.value)}
          >
            <option value="small">Chico</option>
            <option value="normal">Normal</option>
            <option value="large">Grande</option>
          </NativeSelect>
        </Field>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-3">
        {[
          ["visible", "Mostrar bloque"],
          ["bold", "Negrita"],
          ["separator", "Línea superior"],
        ].map(([key, label]) => (
          <Label key={key} className="gap-2 text-xs">
            <Switch
              checked={block[key]}
              onCheckedChange={(value) => changeBlock(key, value)}
            />{" "}
            {label}
          </Label>
        ))}
      </div>
    </section>
  );
}
