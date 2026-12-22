import InternalLayoutEditor from "./InternalLayoutEditor";
import { Field } from "@/components/shared";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Ticket } from "@/components/tickets/Ticket";
import { uuid } from "@/lib/uuid";
import { useState } from "react";
import { Eye, Printer, ReceiptText, Save, ShieldCheck } from "lucide-react";
export function TicketSettings({
  settings,
  designs,
  presets,
  terminalId,
  config,
  request,
  refresh,
  run,
  notify,
  busy,
  print,
}) {
  const [profile, setProfile] = useState("internal");
  const [drafts, setDrafts] = useState(
    () =>
      designs || {
        internal: {
          ...settings,
        },
        fiscal: {
          ...settings,
        },
      },
  );
  const [dirty, setDirty] = useState({});
  const [presetId, setPresetId] = useState("");
  const [presetName, setPresetName] = useState("");
  const [presetOperation, setPresetOperation] = useState("counter");
  const [presetTerminal, setPresetTerminal] = useState("");
  function selectPreset(id) {
    const preset = presets.find((item) => item.id === id);
    setPresetId(id);
    setPresetName(preset?.name ?? "");
    setPresetOperation(preset?.operation ?? "counter");
    setPresetTerminal(preset?.terminal ?? "");
    setDrafts((previous) => ({
      ...previous,
      internal: preset?.design || designs?.internal || settings,
    }));
    setDirty((previous) => ({ ...previous, internal: false }));
  }
  const draft = drafts[profile],
    fiscal = profile === "fiscal";
  const update = (target, k, v) => {
    setDrafts((previous) => ({
      ...previous,
      [target]: {
        ...previous[target],
        [k]: v,
      },
    }));
    setDirty((previous) => ({
      ...previous,
      [target]: true,
    }));
  };
  const change = (k, v) => update(profile, k, v);
  const example = {
    id: "EJEMPLO-" + profile,
    example: true,
    config: {
      ...config,
      grossIncome: config.grossIncome || "DATO DE MUESTRA",
      startDate: config.startDate || "2026-01-01",
    },
    createdAt: new Date().toISOString(),
    date: "2026-11-12",
    status: fiscal ? "authorized" : "internal",
    environment: "homologation",
    type: config.regime === "responsable" ? 6 : 11,
    number: fiscal ? 1 : undefined,
    cae: fiscal ? "MUESTRA SIN VALIDEZ" : undefined,
    caeExpiry: "20261122",
    customer: {
      name: "Cliente de ejemplo",
      doc: "12345678",
      docType: 96,
      vatId: 5,
      address: "Domicilio de muestra",
    },
    payment: "Efectivo",
    received: 1000000,
    change: 350000,
    total: 650000,
    lines: [
      {
        id: "1",
        name: "Producto de ejemplo",
        sku: "001",
        qty: 2,
        price: 250000,
        total: 500000,
        net: 413223,
        tax: 86777,
        vat: 21,
      },
      {
        id: "2",
        name: "Otro producto",
        sku: "002",
        qty: 1,
        price: 150000,
        total: 150000,
        net: 123967,
        tax: 26033,
        vat: 21,
      },
    ],
  };
  async function logo(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!["image/png", "image/jpeg"].includes(f.type) || f.size > 160000) {
      notify("Elegí un PNG o JPG de hasta 160 KB.", true);
      return;
    }
    const target = profile;
    const reader = new FileReader();
    reader.onload = () => update(target, "logo", reader.result);
    reader.onerror = () => notify("No se pudo leer el logo.", true);
    reader.readAsDataURL(f);
  }
  async function save(e) {
    e.preventDefault();
    const target = profile;
    await run(async () => {
      if (target === "internal" && presetId) {
        const id = presetId === "new" ? uuid() : presetId;
        await request("/ticket-presets", {
          id,
          name: presetName,
          operation: presetOperation,
          terminal: presetTerminal,
          design: draft,
        });
        setPresetId(id);
      } else {
        await request("/ticket", { ...draft, profile: target });
      }
      setDirty((previous) => ({
        ...previous,
        [target]: false,
      }));
      await refresh();
      notify(
        `Diseño ${target === "internal" ? "interno" : "ARCA"} guardado para próximos comprobantes.`,
      );
    });
  }
  return (
    <section className="@container min-w-0 space-y-4">
      <Tabs
        value={profile}
        onValueChange={setProfile}
        className="min-w-0 gap-4"
      >
        <TabsList
          aria-label="Tipo de ticket"
          className="self-start group-data-[orientation=horizontal]/tabs:h-auto"
        >
          <TabsTrigger
            value="internal"
            disabled={busy}
            className="min-h-9 px-2.5 text-xs sm:px-4 sm:text-sm"
          >
            <ReceiptText aria-hidden="true" />
            Tickets internos{dirty.internal ? " •" : ""}
          </TabsTrigger>
          <TabsTrigger
            value="fiscal"
            disabled={busy}
            className="min-h-9 px-2.5 text-xs sm:px-4 sm:text-sm"
          >
            <ShieldCheck aria-hidden="true" />
            Facturas ARCA{dirty.fiscal ? " •" : ""}
          </TabsTrigger>
        </TabsList>
        <TabsContent value={profile} key={profile} className="min-w-0">
          <div className="grid min-w-0 items-start gap-4 @4xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,1fr)]">
            <form onSubmit={save} className="min-w-0 pan-panel">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b pan-panel-body">
                <div>
                  <h4 className="pan-section-title">
                    {fiscal
                      ? "Diseño de facturas ARCA"
                      : "Diseño de tickets internos"}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {fiscal
                      ? "Los datos fiscales, el cliente, el CAE y el QR se incluyen siempre."
                      : "Se aplica a ventas y devoluciones internas."}
                  </p>
                </div>
                {dirty[profile] && (
                  <span
                    role="status"
                    className="rounded-md bg-warning px-2 py-1 text-xs text-warning-foreground"
                  >
                    Cambios sin guardar
                  </span>
                )}
              </header>
              <fieldset
                disabled={busy}
                className="m-0 min-w-0 border-0 pan-panel-body"
              >
                {!fiscal && (
                  <div className="mb-4 rounded-lg border p-3">
                    <Field label="Plantilla de ticket">
                      <NativeSelect
                        value={presetId}
                        onChange={(e) => selectPreset(e.target.value)}
                      >
                        <option value="">Diseño predeterminado</option>
                        {presets.map((preset) => (
                          <option key={preset.id} value={preset.id}>
                            {preset.name}
                          </option>
                        ))}
                        <option value="new">Nueva plantilla…</option>
                      </NativeSelect>
                    </Field>
                    {presetId && (
                      <div className="grid gap-x-3 @lg:grid-cols-3">
                        <Field label="Nombre">
                          <Input
                            value={presetName}
                            required
                            maxLength={60}
                            onChange={(e) => setPresetName(e.target.value)}
                          />
                        </Field>
                        <Field label="Operación">
                          <NativeSelect
                            value={presetOperation}
                            onChange={(e) => setPresetOperation(e.target.value)}
                          >
                            <option value="all">Todas</option>
                            <option value="counter">Mostrador</option>
                            <option value="table">Mesas</option>
                            <option value="takeaway">Para llevar</option>
                            <option value="delivery">Delivery</option>
                          </NativeSelect>
                        </Field>
                        <Field label="Terminal">
                          <NativeSelect
                            value={presetTerminal}
                            onChange={(e) => setPresetTerminal(e.target.value)}
                          >
                            <option value="">Todas</option>
                            <option value={terminalId}>Esta terminal</option>
                            {presetTerminal &&
                              presetTerminal !== terminalId && (
                                <option value={presetTerminal}>
                                  Otra terminal
                                </option>
                              )}
                          </NativeSelect>
                        </Field>
                      </div>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-x-4 @lg:grid-cols-2">
                  <Field label="Ancho del papel">
                    <NativeSelect
                      value={draft.width}
                      onChange={(e) => change("width", Number(e.target.value))}
                    >
                      <option value="58">58 mm</option>
                      <option value="80">80 mm</option>
                    </NativeSelect>
                  </Field>
                  <Field label="Tamaño de letra">
                    <NativeSelect
                      value={draft.fontSize}
                      onChange={(e) =>
                        change("fontSize", Number(e.target.value))
                      }
                    >
                      {[10, 11, 12, 13, 14].map((n) => (
                        <option key={n} value={n}>
                          {n} px
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                </div>
                <Field label="Nombre comercial (opcional)">
                  <Input
                    value={draft.title}
                    maxLength={80}
                    onChange={(e) => change("title", e.target.value)}
                    placeholder={config.name}
                  />
                </Field>
                <Field label="Teléfono, redes o sitio web">
                  <Input
                    maxLength={150}
                    value={draft.contact}
                    onChange={(e) => change("contact", e.target.value)}
                  />
                </Field>
                <div className="grid grid-cols-1 gap-x-4 @lg:grid-cols-2">
                  <Field label="Mensaje de cabecera">
                    <Textarea
                      rows={2}
                      maxLength={300}
                      value={draft.header}
                      onChange={(e) => change("header", e.target.value)}
                    />
                  </Field>
                  <Field label="Mensaje al pie">
                    <Textarea
                      rows={2}
                      maxLength={300}
                      value={draft.footer}
                      onChange={(e) => change("footer", e.target.value)}
                    />
                  </Field>
                </div>
                <Field label="Logo (PNG/JPG · hasta 160 KB)">
                  <Input
                    key={profile}
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={logo}
                  />
                </Field>
                {draft.logo && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => change("logo", "")}
                  >
                    Quitar logo
                  </Button>
                )}
                {(fiscal || !draft.layout) && (
                  <Label className="my-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                    <Switch
                      checked={fiscal || draft.showCustomer}
                      disabled={fiscal}
                      onCheckedChange={(checked) =>
                        change("showCustomer", checked)
                      }
                    />
                    {fiscal ? "Cliente incluido en ARCA" : "Mostrar cliente"}
                  </Label>
                )}
                <Label className="my-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                  <Switch
                    checked={draft.showSku}
                    onCheckedChange={(checked) => change("showSku", checked)}
                  />
                  Mostrar códigos de productos
                </Label>
                {!fiscal && (
                  <InternalLayoutEditor
                    draft={draft}
                    onChange={(layout) => change("layout", layout)}
                  />
                )}
                <div className="settings-actions">
                  <Button type="submit">
                    <Save aria-hidden="true" /> Guardar diseño{" "}
                    {fiscal ? "ARCA" : "interno"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => print(example, draft, true)}
                  >
                    <Printer size={16} />
                    Imprimir prueba
                  </Button>
                </div>
              </fieldset>
            </form>
            <aside
              className="min-w-0 overflow-hidden pan-panel @4xl:sticky @4xl:top-4"
              aria-label="Vista previa del ticket"
            >
              <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                <h4 className="flex items-center gap-2 text-sm font-semibold">
                  <Eye size={16} aria-hidden="true" />
                  Vista previa
                </h4>
                <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                  {draft.width} mm
                </span>
              </div>
              <div className="max-h-[72dvh] overflow-auto bg-muted/70 p-4 sm:p-5">
                <div className="mx-auto w-max shadow-md">
                  <Ticket
                    key={profile}
                    sale={example}
                    settings={draft}
                    example
                  />
                </div>
              </div>
            </aside>
          </div>
        </TabsContent>
      </Tabs>
    </section>
  );
}
