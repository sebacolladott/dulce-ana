import { IconLabel } from "@/components/IconLabel";
import { CalendarClock, FileUp, FolderOpen } from "lucide-react";
import { Save } from "lucide-react";
import FilteredList from "@/components/FilteredList";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/shared";
import { request } from "@/lib/api";
import { useApp } from "@/app/AppContext";
import { date } from "@/lib/display";
const names = {
  product: "Productos",
  customer: "Clientes",
  sale: "Comprobantes",
  shift: "Cajas",
  cafeTable: "Mesas",
  cafeOrder: "Pedidos",
  cafeReservation: "Reservas",
};
export default function BackupSettings() {
  const { run, busy, notify } = useApp();
  const [state, setState] = useState(null),
    [form, setForm] = useState(null),
    [error, setError] = useState(""),
    [preview, setPreview] = useState(null),
    [confirm, setConfirm] = useState(""),
    [restored, setRestored] = useState(null);
  async function load(initial = false) {
    const value = await request("/backups");
    setState(value);
    if (initial) setForm(value.settings);
  }
  useEffect(() => {
    load(true).catch((e) => setError(e.message));
  }, []);
  async function review(body) {
    setPreview(null);
    setConfirm("");
    await run(async () => setPreview(await request("/backups/preview", body)));
  }
  async function download(name) {
    await run(async () => {
      const value = await request(
        "/backups/download/" + encodeURIComponent(name),
      );
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(value)], { type: "application/json" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("Descarga del respaldo iniciada.");
    });
  }
  if (error)
    return (
      <p role="alert" className="text-destructive">
        {error}
      </p>
    );
  if (!state) return <p>Cargando respaldos…</p>;
  if (!state.managed)
    return (
      <section className="pan-panel pan-panel-body">
        <h3 className="pan-section-title">Copias de seguridad</h3>
        <p className="mt-3">{state.message}</p>
      </section>
    );
  return (
    <div className="space-y-4">
      {state.lastRestore && (
        <p className="rounded-lg border border-primary/20 bg-secondary p-3 text-sm">
          Última restauración: {date(state.lastRestore.at)}. Copia del estado
          anterior:{" "}
          <span className="break-all">{state.lastRestore.safety}</span>.
        </p>
      )}
      <section className="space-y-4 pan-panel pan-panel-body">
        <Field label="Segunda carpeta de respaldo (opcional)">
          <Input
            value={form.mirrorFolder || ""}
            onChange={(e) => setForm({ ...form, mirrorFolder: e.target.value })}
            placeholder="Ruta de otro disco o carpeta de red"
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          Cada copia nueva se duplica aquí. Elegí otro disco o equipo. Las
          copias de esta carpeta no se borran automáticamente.
        </p>
        {state.settings.lastMirrorError && (
          <p role="alert" className="text-sm text-destructive">
            Segunda copia sin confirmar: {state.settings.lastMirrorError}. La
            copia principal se conserva.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="pan-section-title">Copias de seguridad</h3>
            <p className="text-sm text-muted-foreground">
              Protegé productos, clientes, comprobantes, caja y cafetería.
            </p>
          </div>
          <Button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await request("/backups/create", {});
                await load();
                notify("Copia guardada. Podés descargarla desde el historial.");
              })
            }
          >
            Crear respaldo ahora
          </Button>
        </div>
        <p className="text-sm">
          Los archivos incluyen los diseños de tickets, salas, plano, pedidos y
          reservas. No incluyen certificados ni claves de ARCA, conexión de red
          ni impresoras. Al restaurar se conservan los de esta PC; en una PC
          nueva hay que configurarlos.
        </p>
        <p className="rounded-lg bg-warning text-warning-foreground p-3 text-sm">
          Una copia en el mismo disco no protege contra una falla del equipo.
          Elegí otra unidad o descargá regularmente una copia para guardarla
          fuera de esta PC. Los archivos contienen datos del negocio y no están
          cifrados.
        </p>
      </section>
      <section className="space-y-4 pan-panel pan-panel-body">
        <h3 className="pan-section-title">
          <IconLabel icon={CalendarClock}>Copias automáticas</IconLabel>
        </h3>
        {(state.settings.lastError || state.error) && (
          <p role="alert" className="text-sm text-destructive">
            {state.settings.lastError || state.error}
          </p>
        )}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const settings = await request("/backups/settings", form);
              setForm(settings);
              await load();
              notify("Programación de respaldos guardada.");
            });
          }}
        >
          <Label className="flex items-center gap-2 text-sm">
            <Switch
              checked={form.enabled}
              onCheckedChange={(checked) =>
                setForm({ ...form, enabled: checked })
              }
            />
            Crear copias automáticamente mientras el servidor está en ejecución
          </Label>
          <Field label="Carpeta de destino en la PC servidor">
            <Input
              required
              value={form.folder}
              onChange={(e) => setForm({ ...form, folder: e.target.value })}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Frecuencia">
              <NativeSelect
                value={form.intervalHours}
                onChange={(e) =>
                  setForm({ ...form, intervalHours: Number(e.target.value) })
                }
              >
                <option value={1}>Cada hora</option>
                <option value={6}>Cada 6 horas</option>
                <option value={24}>Cada 24 horas</option>
              </NativeSelect>
            </Field>
            <Field label="Copias automáticas a conservar">
              <Input
                type="number"
                min="7"
                max="90"
                required
                value={form.retain}
                onChange={(e) =>
                  setForm({ ...form, retain: Number(e.target.value) })
                }
              />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">
            Si Dulce Ana estaba cerrada, la copia pendiente se realiza al abrirlo. Las
            copias manuales y previas a restaurar no se borran automáticamente.
            Cambiar de carpeta no mueve las copias anteriores.
          </p>
          <p className="text-sm">
            Última copia automática:{" "}
            {state.settings.lastAutomatic
              ? date(state.settings.lastAutomatic)
              : "Todavía no se realizó"}
          </p>
          <div className="settings-actions">
            <Button disabled={busy}>
              <Save aria-hidden="true" /> Guardar programación
            </Button>
          </div>
        </form>
      </section>
      <section className="space-y-4 pan-panel pan-panel-body">
        <h3 className="pan-section-title">
          <IconLabel icon={FileUp}>Restaurar desde un archivo</IconLabel>
        </h3>
        <p className="text-sm text-muted-foreground">
          Admite respaldos nuevos y exportaciones JSON anteriores de Dulce Ana, hasta
          50 MB. Primero se revisa el archivo; seleccionarlo no modifica datos.
        </p>
        <Input
          aria-label="Archivo de respaldo"
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setPreview(null);
            setConfirm("");
            await run(async () => {
              if (file.size > 50 * 1024 * 1024)
                throw Error("El archivo supera 50 MB.");
              let value;
              try {
                value = JSON.parse(await file.text());
              } catch {
                throw Error("No se pudo leer el JSON del respaldo.");
              }
              setPreview(await request("/backups/preview", { backup: value }));
            });
          }}
        />
        <p className="text-sm">
          Para restaurar, cerrá la caja y resolvé los comprobantes pendientes.
          Se reemplazan los datos del negocio; se guarda una copia previa antes
          de aplicar cambios. Las demás terminales recargarán sus datos y
          perderán borradores sin guardar.
        </p>
      </section>
      <section className="space-y-3 pan-panel pan-panel-body">
        <div className="flex justify-between gap-3">
          <h3 className="pan-section-title">
            <IconLabel icon={FolderOpen}>
              Copias guardadas en esta carpeta
            </IconLabel>
          </h3>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => run(() => load())}
          >
            Actualizar
          </Button>
        </div>
        {!state.copies.length && (
          <p className="text-sm text-muted-foreground">
            Todavía no hay copias en esta carpeta.
          </p>
        )}
        <FilteredList
          items={state.copies}
          search="Buscar archivo de respaldo"
          fields={(copy) => [copy.name]}
          facets={[
            {
              label: "Todos los tipos de respaldo",
              get: (copy) => copy.reason,
              options: [
                ["automatic", "Automático"],
                ["safety", "De seguridad"],
                ["manual", "Manual"],
              ],
            },
          ]}
          dateField={(copy) => copy.createdAt}
        >
          {(results) => (
            <div className="max-h-96 space-y-2 overflow-auto">
              {results.map((copy) => (
                <article
                  key={copy.name}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {date(copy.createdAt)} ·{" "}
                      {copy.reason === "automatic"
                        ? "Automática"
                        : copy.reason === "safety"
                          ? "Antes de restaurar"
                          : "Manual"}
                    </p>
                    <p className="break-all text-xs text-muted-foreground">
                      {copy.name} · {(copy.bytes / 1024).toFixed(0)} KB
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => download(copy.name)}
                    >
                      Descargar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => review({ name: copy.name })}
                    >
                      Revisar y restaurar
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </FilteredList>
      </section>
      {preview && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v && !busy) setPreview(null);
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-auto">
            <DialogTitle>Revisar restauración</DialogTitle>
            <p className="text-sm">
              <strong>{preview.business}</strong> · {date(preview.createdAt)}
              {preview.cuit && ` · CUIT ${preview.cuit}`}
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-2">Datos</th>
                  <th>Actuales</th>
                  <th>En la copia</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(names).map(([kind, name]) => (
                  <tr key={kind}>
                    <td className="py-1">{name}</td>
                    <td>{preview.current.counts[kind]}</td>
                    <td>{preview.counts[kind]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="rounded-lg bg-warning text-warning-foreground p-3 text-sm">
              Se reemplazarán los datos actuales por esta copia. La copia previa
              quedará en el historial para recuperar el estado anterior. No se
              sobrescriben comprobantes fiscales más recientes.
            </p>
            {preview.pending > 0 && (
              <p className="text-sm">
                La copia tiene {preview.pending} comprobantes pendientes:
                deberás resolverlos después de restaurar.
              </p>
            )}
            <Field label="Escribí RESTAURAR para confirmar">
              <Input
                autoComplete="off"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </Field>
            <Button
              variant="destructive"
              disabled={busy || confirm !== "RESTAURAR"}
              onClick={() =>
                run(async () => {
                  const result = await request("/backups/restore", {
                    token: preview.token,
                    confirm,
                  });
                  setRestored(result);
                  setPreview(null);
                })
              }
            >
              Crear copia previa y restaurar
            </Button>
          </DialogContent>
        </Dialog>
      )}
      {restored && (
        <Dialog open>
          <DialogContent showCloseButton={false}>
            <DialogTitle>Datos restaurados</DialogTitle>
            <p>
              Se guardó la copia previa {restored.safety}. Volvé a abrir la
              aplicación para trabajar con los datos restaurados.
            </p>
            <Button onClick={() => window.location.reload()}>
              Recargar Dulce Ana
            </Button>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
