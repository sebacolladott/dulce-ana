import PanMark from "@/components/PanMark";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import ConnectionRecovery from "@/components/settings/ConnectionRecovery";
import { setAccessKey, isLocalApp } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { LoaderCircle } from "lucide-react";
import { useApp } from "@/app/AppContext";
export default function LoadingView() {
  const { error, refresh } = useApp();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-muted/40 text-muted-foreground [&>h2]:text-4xl [&>p]:text-sm">
      <h2 className="flex items-center gap-3 font-heading font-bold tracking-tight">
        <PanMark className="size-12" />
        Dulce Ana
      </h2>
      {error ? (
        <>
          <p>No pudimos conectar con el servidor.</p>
          <code>{error}</code>
          {isLocalApp ? (
            <ConnectionRecovery retry={refresh} />
          ) : (
            <form
              className="w-full max-w-sm space-y-3 rounded-lg border border-border bg-background p-5"
              onSubmit={(e) => {
                e.preventDefault();
                setAccessKey(new FormData(e.currentTarget).get("key"));
                refresh();
              }}
            >
              <Label className="text-sm" htmlFor="network-key">
                Clave de acceso de la PC servidor
              </Label>
              <PasswordInput
                id="network-key"
                name="key"

                autoComplete="off"
                required
              />
              <Button type="submit" className="w-full">
                Conectar
              </Button>
              <p className="text-xs">
                La clave está en Configuración → Red local de la PC servidor.
                Mantené el servidor de Dulce Ana en ejecución en esa computadora.
              </p>
            </form>
          )}
        </>
      ) : (
        <>
          <LoaderCircle className="animate-spin" />
          <p>Preparando tu negocio…</p>
        </>
      )}
    </div>
  );
}
