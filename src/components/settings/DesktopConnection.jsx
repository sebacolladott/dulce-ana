import { Link2, Laptop } from "lucide-react";
import { PasswordInput } from "@/components/ui/password-input";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared";
import { request, isLocalApp } from "@/lib/api";
export default function DesktopConnection({ recovery = false }) {
  const [connection, setConnection] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isLocalApp)
      request("/client")
        .then(setConnection)
        .catch((e) => setError(e.message));
  }, []);
  if (!isLocalApp) return null;
  async function change(value) {
    setBusy(true);
    setError("");
    try {
      await request("/client", value);
      window.location.reload();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-lg border bg-muted/25 p-4 text-foreground">
      <h3 className="pan-section-title">
        Conectar esta app a otra PC
      </h3>
      <p className="text-sm text-muted-foreground">
        En la PC principal activá el servidor en Red local. Acá ingresá su
        dirección y clave. No hace falta abrir un navegador.
      </p>
      {connection?.enabled && (
        <p className="text-sm">
          Conectada a <strong className="break-all">{connection.url}</strong>
        </p>
      )}
      {error && (!recovery || connection) && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {recovery && !connection && (
        <p className="text-xs text-muted-foreground">Iniciá el servicio de esta app para ingresar la dirección y la clave.</p>
      )}
      {connection && (
        <form
          key={connection.url}
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const v = new FormData(e.currentTarget);
            change({ enabled: true, url: v.get("url"), key: v.get("key") });
          }}
        >
          <Field label="Dirección de la PC servidor">
            <Input
              name="url"
              type="url"
              placeholder="http://192.168.1.20:38477"
              defaultValue={connection.url}
              required
            />
          </Field>
          <Field label="Clave del servidor">
            <PasswordInput name="key" autoComplete="off" required />
          </Field>
          <p className="text-xs text-muted-foreground">
            Cambiar de modo cierra la venta en preparación. Los datos guardados
            de esta PC se conservan separados: no se copian ni se mezclan con
            los del servidor.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} type="submit">
              <Link2 aria-hidden="true" /> {busy ? "Conectando…" : "Conectar app al servidor"}
            </Button>
            {connection.enabled && (
              <Button
                disabled={busy}
                type="button"
                variant="outline"
                onClick={() => change({ enabled: false })}
              >
                <Laptop aria-hidden="true" /> Volver a los datos de esta PC
              </Button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
