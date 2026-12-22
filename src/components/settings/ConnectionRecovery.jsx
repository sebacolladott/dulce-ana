import { invoke } from "@tauri-apps/api/core";
import { Laptop, LoaderCircle, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { request } from "@/lib/api";
import DesktopConnection from "./DesktopConnection";

const canStartLocally = Boolean(window.__TAURI_INTERNALS__);

export default function ConnectionRecovery({ retry }) {
  const [retryCount, setRetryCount] = useState(0);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");

  async function start() {
    setStarting(true);
    setStartError("");
    try {
      await invoke("start_local_server");
      // The client settings endpoint is local even when another PC owns the data.
      for (let attempt = 0; attempt < 14; attempt++) {
        try {
          await request("/client");
          window.location.reload();
          return;
        } catch (error) {
          if (attempt === 13) {
            throw new Error(`Dulce Ana no quedó disponible en esta PC. ${error.message}`);
          }
          await new Promise((resolve) => setTimeout(resolve, 750));
        }
      }
    } catch (error) {
      setStartError(String(error.message || error));
      setStarting(false);
    }
  }

  return (
    <div className="w-full max-w-xl space-y-4">
      {canStartLocally && (
        <section className="space-y-3 pan-panel pan-panel-body text-foreground">
          <h3 className="font-heading font-semibold">Usar Dulce Ana en esta PC</h3>
          <p className="text-sm text-muted-foreground">
            Iniciá el servicio de esta app. Si querés compartir tus datos con otras
            cajas, después podés activar Red local en Configuración.
          </p>
          <Button disabled={starting} onClick={start}>
            {starting ? <LoaderCircle className="animate-spin" /> : <Laptop />}
            {starting ? "Iniciando Dulce Ana…" : "Iniciar Dulce Ana en esta PC"}
          </Button>
          {startError && <p role="alert" className="text-sm text-destructive">{startError}</p>}
        </section>
      )}
      <Button variant="outline" onClick={() => { retry(); setRetryCount((count) => count + 1); }} disabled={starting}>
        <RefreshCw /> Reintentar conexión
      </Button>
      <DesktopConnection key={retryCount} recovery />
    </div>
  );
}
