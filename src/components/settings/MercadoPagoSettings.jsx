import { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, QrCode, Save } from "lucide-react";
import { useApp } from "@/app/AppContext";
import { Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { request } from "@/lib/api";

function PaymentForm({ channel, settings, busy, onSave }) {
  const qr = channel === "qr";
  const Icon = qr ? QrCode : CreditCard;
  const [enabled, setEnabled] = useState(settings.enabled);
  const [target, setTarget] = useState(settings.target);
  const [token, setToken] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (await onSave({ channel, enabled, target, token })) setToken("");
  }

  return (
    <form className="pan-panel pan-panel-body space-y-4" onSubmit={submit}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="pan-section-title flex items-center gap-2">
          <Icon size={17} aria-hidden="true" /> {qr ? "QR dinámico" : "Point"}
        </h3>
        <span className="flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
          {settings.enabled && <CheckCircle2 size={13} aria-hidden="true" />}
          {settings.enabled ? "Activado" : "Desactivado"}
        </span>
      </div>
      <Label className="flex items-center gap-2">
        <Switch
          checked={enabled}
          onCheckedChange={setEnabled}
          disabled={busy}
        />
        {qr ? "Habilitar pagos con QR" : "Habilitar pagos con Point"}
      </Label>
      <Field
        label={
          qr
            ? "Identificador externo de la caja"
            : "Identificador de la terminal"
        }
        description={
          qr
            ? "Ingresá el external_id de la caja creada en Mercado Pago."
            : "Ingresá el ID completo del lector configurado en modo PDV."
        }
      >
        <Input
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          required={enabled}
          maxLength={120}
          disabled={busy}
        />
      </Field>
      <Field
        label="Access Token de producción"
        description={
          settings.hasToken
            ? "Hay una credencial guardada. Dejá este campo vacío para conservarla."
            : "Copialo desde las credenciales de tu aplicación en Mercado Pago."
        }
      >
        <Input
          type="password"
          autoComplete="new-password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          required={enabled && !settings.hasToken}
          maxLength={512}
          disabled={busy}
        />
      </Field>
      <div className="settings-actions">
        <Button type="submit" disabled={busy}>
          <Save aria-hidden="true" /> Guardar {qr ? "QR" : "Point"}
        </Button>
      </div>
    </form>
  );
}

export default function MercadoPagoSettings() {
  const { run, refresh, busy, notify } = useApp();
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    request("/mercado-pago-settings")
      .then((value) => {
        if (active) setSettings(value);
      })
      .catch((problem) => {
        if (active) setError(problem.message);
      });
    return () => {
      active = false;
    };
  }, []);

  async function save(body) {
    let saved = false;
    await run(async () => {
      setSettings(await request("/mercado-pago-settings", body));
      saved = true;
      await refresh();
      notify("Configuración de Mercado Pago guardada.");
    });
    return saved;
  }

  if (!settings)
    return (
      <div className="pan-panel pan-panel-body">
        <p className="text-sm" role={error ? "alert" : "status"}>
          {error || "Cargando configuración…"}
        </p>
      </div>
    );
  return (
    <div className="@container space-y-4">
      {settings.error && (
        <p
          role="alert"
          className="rounded-lg border border-warning-border bg-warning p-3 text-sm text-warning-foreground"
        >
          {settings.error}
        </p>
      )}
      <div className="grid items-start gap-4 @3xl:grid-cols-2">
        <PaymentForm
          channel="qr"
          settings={settings.qr}
          onSave={save}
          busy={busy}
        />
        <PaymentForm
          channel="point"
          settings={settings.point}
          onSave={save}
          busy={busy}
        />
      </div>
    </div>
  );
}
