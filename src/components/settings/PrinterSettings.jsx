import { IconLabel } from "@/components/IconLabel";
import { Save } from "lucide-react";
import { Field } from "@/components/shared";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { Printer, RefreshCw } from "lucide-react";
export default function PrinterSettings({
  settings,
  request,
  refresh,
  run,
  notify,
  busy,
}) {
  const [list, setList] = useState([]),
    [printer, setPrinter] = useState(settings?.printer || ""),
    [auto, setAuto] = useState(!!settings?.autoPrint),
    [autoComandas, setAutoComandas] = useState(!!settings?.autoComandas),
    [stations, setStations] = useState(
      settings?.stations || {
        bar: { printer: "", width: 80 },
        kitchen: { printer: "", width: 80 },
      },
    );
  return (
    <section className="min-w-0 overflow-hidden pan-panel pan-panel-body space-y-4 [&_h3]:flex [&_h3]:items-center [&_h3]:gap-2 [&_p]:text-xs [&_p]:leading-relaxed [&_p]:text-muted-foreground">
      <h3 className="pan-section-title">
        <Printer size={19} /> Impresión rápida
      </h3>
      <p>
        Elegí una impresora de Windows. La impresión automática envía el ticket
        a la cola sin abrir un diálogo.
      </p>
      <Button
        disabled={busy}
        onClick={() =>
          run(async () => {
            setList(await request("/printers"));
            notify("Lista de impresoras actualizada.");
          })
        }
        variant="outline"
      >
        <RefreshCw size={15} />
        Buscar impresoras
      </Button>
      <Field label="Impresora preferida">
        <NativeSelect
          value={printer}
          onChange={(e) => setPrinter(e.target.value)}
        >
          <option value="">Usar diálogo / guardar PDF</option>
          {printer && !list.some((p) => p.name === printer) && (
            <option value={printer}>{printer}</option>
          )}
          {list
            .filter((p) => !p.virtual)
            .map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
        </NativeSelect>
      </Field>
      <div className="space-y-3 rounded-lg border p-4">
        <h3 className="pan-section-title"><IconLabel icon={Printer}>Comandas por sector</IconLabel></h3>
        <p>
          Asigná el sector de cada producto en Cafetería → Carta. Las impresoras
          deben estar instaladas en Windows en la PC servidor, incluidas las
          impresoras de red.
        </p>
        {Object.entries({ bar: "Barra", kitchen: "Cocina" }).map(
          ([key, label]) => (
            <div key={key} className="grid gap-3 sm:grid-cols-[1fr_120px]">
              <Label className="space-y-1 text-sm">
                {label}
                <NativeSelect
                  aria-label={`Impresora de ${label}`}
                  value={stations[key]?.printer || ""}
                  onChange={(e) =>
                    setStations({
                      ...stations,
                      [key]: { ...stations[key], printer: e.target.value },
                    })
                  }
                >
                  <option value="">Sin asignar</option>
                  {stations[key]?.printer &&
                    !list.some((p) => p.name === stations[key].printer) && (
                      <option>{stations[key].printer}</option>
                    )}
                  {list
                    .filter((p) => !p.virtual)
                    .map((p) => (
                      <option key={p.name}>{p.name}</option>
                    ))}
                </NativeSelect>
              </Label>
              <Label className="space-y-1 text-sm">
                Papel
                <NativeSelect
                  aria-label={`Papel de ${label}`}
                  value={stations[key]?.width || 80}
                  onChange={(e) =>
                    setStations({
                      ...stations,
                      [key]: {
                        ...stations[key],
                        width: Number(e.target.value),
                      },
                    })
                  }
                >
                  <option value={80}>80 mm</option>
                  <option value={58}>58 mm</option>
                </NativeSelect>
              </Label>
            </div>
          ),
        )}
        <Label className="flex gap-2 text-sm">
          <Switch
            checked={autoComandas}
            onCheckedChange={(checked) => setAutoComandas(checked)}
          />
          Imprimir nuevos productos al enviarlos a barra / cocina
        </Label>
        <p>
          Se imprime una comanda por sector con los productos nuevos. Las copias
          se imprimen desde el pedido. Si falta una impresora no se desvía el
          trabajo a la caja.
        </p>
      </div>
      <Label className="my-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Switch
          checked={auto}
          onCheckedChange={(checked) => setAuto(checked)}
        />
        Imprimir automáticamente al confirmar una venta o nota autorizada
      </Label>
      <Button
        disabled={busy}
        onClick={() =>
          run(async () => {
            await request("/printing", {
              printer,
              autoPrint: auto,
              stations,
              autoComandas,
            });
            await refresh();
            notify("Preferencias de impresión guardadas.");
          })
        }
        data-primary-action
        variant="default"
      >
        <Save aria-hidden="true" /> Guardar impresoras
      </Button>
      <p className="mt-3 block text-[10px] leading-relaxed text-muted-foreground">
        Los rechazos y estados pendientes no se imprimen automáticamente. Si
        falla la impresión, la venta sigue guardada: reimprimí desde
        Comprobantes. La cola de Windows no confirma que haya salido el papel.
      </p>
    </section>
  );
}
