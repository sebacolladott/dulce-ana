import PanMark from "@/components/PanMark";
import { PasswordInput } from "@/components/ui/password-input";
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared";
import { request, setSession, setAccessKey, isLocalApp } from "@/lib/api";
import ConnectionRecovery from "@/components/settings/ConnectionRecovery";
export default function AuthBoundary({ children }) {
  const [status, setStatus] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const checking = useRef(false);
  async function check() {
    if (checking.current) return;
    checking.current = true;
    try {
      setStatus(await request("/auth/status"));
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      checking.current = false;
    }
  }
  useEffect(() => {
    check();
    const lock = () => {
      setSession("");
      setStatus({ enabled: true, user: null });
    };
    window.addEventListener("pan-auth-required", lock);
    return () => window.removeEventListener("pan-auth-required", lock);
  }, []);
  useEffect(() => {
    if (status) return;
    const timer = setInterval(check, 5000);
    return () => clearInterval(timer);
  }, [status]);
  if (status && (!status.enabled || status.user)) return children;
  return (
    <div className="grid min-h-dvh place-items-center bg-muted/40 p-6">
      <div className="w-full max-w-sm space-y-5 rounded-xl border bg-background p-6 shadow-sm">
        <h1 className="flex items-center gap-3 font-heading text-3xl font-bold text-primary">
          <PanMark className="size-12" />
          Dulce Ana
        </h1>
        <h2 className="text-lg font-semibold">
          {status ? "Iniciar sesión" : error ? "Iniciar o conectar Dulce Ana" : "Conectando con Dulce Ana"}
        </h2>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {status ? (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const body = Object.fromEntries(new FormData(e.currentTarget));
                const result = await request("/auth/login", body);
                setSession(result.token);
                window.location.reload();
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Usuario">
              <Input
                name="username"
                autoFocus
                autoComplete="username"
                required
              />
            </Field>
            <Field label="PIN">
              <PasswordInput
                name="pin"

                inputMode="numeric"
                pattern="[0-9]{6,12}"
                minLength={6}
                maxLength={12}
                autoComplete="current-password"
                required
              />
            </Field>
            <Button type="submit" className="w-full" disabled={busy}>
              Entrar
            </Button>
            <p className="text-xs text-muted-foreground">
              Sesión de hasta 8 horas. Si olvidaste el PIN, pedile a un
              administrador que lo restablezca.
            </p>
          </form>
        ) : (
          <>
            {isLocalApp ? (
              <ConnectionRecovery retry={check} />
            ) : (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  setAccessKey(new FormData(e.currentTarget).get("key"));
                  check();
                }}
              >
                <Field label="Clave del servidor">
                  <PasswordInput name="key" required />
                </Field>
                <Button type="submit">Conectar</Button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
