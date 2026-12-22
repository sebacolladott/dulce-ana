import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { check } from "@tauri-apps/plugin-updater";
import { Button } from "@/components/ui/button";

export const desktopUpdates =
  Boolean(window.__TAURI_INTERNALS__) && !import.meta.env.DEV;

export function useDesktopUpdates() {
  const [state, setState] = useState({ status: "idle" });
  const busy = useRef(false);
  const resource = useRef(null);

  async function search() {
    if (!desktopUpdates || busy.current) return;
    busy.current = true;
    setState({ status: "checking" });
    try {
      await resource.current?.close().catch(() => {});
      resource.current = null;
      if (!(await invoke("updates_configured"))) {
        setState({ status: "unconfigured" });
        return;
      }
      resource.current = await check({ timeout: 15000 });
      setState(
        resource.current
          ? { status: "available", version: resource.current.version }
          : { status: "current" },
      );
    } catch {
      setState({ status: "check-error" });
    } finally {
      busy.current = false;
    }
  }

  useEffect(() => {
    void search();
  }, []);

  async function install() {
    const update = resource.current;
    if (!update || busy.current) return;
    busy.current = true;
    setState({ status: "installing" });
    try {
      await update.downloadAndInstall();
      setState({ status: "installed" });
    } catch {
      setState({ status: "install-error", version: update.version });
    } finally {
      busy.current = false;
    }
  }

  return { ...state, search, install };
}

const messages = {
  checking: "Buscando actualizaciones…",
  current: "Dulce Ana está actualizada.",
  unconfigured:
    "Esta instalación todavía no tiene un canal de actualizaciones configurado.",
  "check-error":
    "No se pudo consultar el canal de actualizaciones. Probá de nuevo.",
  installing: "Descargando y verificando la actualización…",
  "install-error":
    "No se pudo instalar la actualización. Podés volver a buscarla.",
  installed:
    "Actualización instalada. Volvé a abrir Dulce Ana si la ventana se cierra.",
};

export function DesktopUpdates({ updates, operationInProgress }) {
  const { status, version, search, install } = updates;
  const working = status === "checking" || status === "installing";
  return (
    <section className="space-y-3 pan-panel pan-panel-body">
      <h2 className="pan-section-title">Buscar actualizaciones</h2>
      <p role="status" className="text-sm text-muted-foreground">
        {status === "available"
          ? `Está disponible Dulce Ana ${version}.`
          : messages[status]}
      </p>
      {status === "available" && (
        <p className="text-sm">
          Terminá la operación actual. Dulce Ana se cerrará para instalar la
          actualización.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={search} disabled={working}>
          <RefreshCw aria-hidden="true" /> Buscar actualizaciones
        </Button>
        {status === "available" && (
          <Button onClick={install} disabled={operationInProgress}>
            Descargar e instalar
          </Button>
        )}
      </div>
    </section>
  );
}
