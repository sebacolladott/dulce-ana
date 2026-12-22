import { Network } from "lucide-react";
import DesktopConnection from "@/components/settings/DesktopConnection";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared";
import { request } from "@/lib/api";
import { useApp } from "@/app/AppContext";
export default function NetworkSettings() {
  const { run, busy, notify } = useApp();
  const [network, setNetwork] = useState(null);
  const [error, setError] = useState("");
  const [showKey, setShowKey] = useState(false);
  useEffect(() => {
    request("/network")
      .then(setNetwork)
      .catch((e) => setError(e.message));
  }, []);
  async function change(value) {
    await run(async () => {
      const result = await request("/network", value);
      setNetwork(result);
      notify(
        result.enabled
          ? "Servidor de red local activo."
          : "Acceso de red desactivado.",
      );
    });
  }
  return (
    <section className="space-y-4 pan-panel pan-panel-body">
      <h3 className="pan-section-title">Conexión de terminales</h3>
      <DesktopConnection />
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!network && !error && <p>Cargando configuración…</p>}
      {network?.client ? (
        <>
          <p>
            Esta computadora está conectada al servidor{" "}
            <strong>{network.serverUrl || location.host}</strong>.
          </p>
          <p className="text-sm text-muted-foreground">
            Productos, ventas y caja son compartidos. Los cambios se actualizan
            cada tres segundos. La impresión directa usa la impresora de la PC
            servidor; PDF/otra impresora usa este equipo.
          </p>
          <p className="text-sm">
            Para cambiar la clave o desactivar el acceso, usá Dulce Ana en la PC
            servidor.
          </p>
        </>
      ) : (
        network && (
          <>
            <p className="text-sm text-muted-foreground">
              Usá esta PC como servidor y conectá las otras apps instaladas con
              la dirección de abajo. También podés entrar desde el navegador.
              Todas comparten la misma base de datos. Cada terminal abre y cierra su propia caja.
            </p>
            <p className="text-sm">
              Mantené esta PC encendida y el servidor de Dulce Ana en ejecución. Usá
              una red privada de confianza: la conexión local es HTTP. No abras
              este puerto hacia Internet.
            </p>
            {network.error && (
              <p role="alert" className="text-destructive">
                No se pudo iniciar la red: {network.error}
              </p>
            )}
            <form
              key={network.port}
              onSubmit={(e) => {
                e.preventDefault();
                change({
                  enabled: true,
                  port: Number(new FormData(e.currentTarget).get("port")),
                });
              }}
              className="flex w-full flex-wrap items-end gap-3"
            >
              <Field label="Puerto de red">
                <Input
                  name="port"
                  type="number"
                  min="1024"
                  max="65535"
                  required
                  defaultValue={network.port}
                />
              </Field>
              <Button disabled={busy} type="submit">
                <Network aria-hidden="true" />{" "}
                {network.enabled ? "Aplicar puerto" : "Activar servidor local"}
              </Button>
              {network.enabled && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => change({ enabled: false })}
                >
                  Desactivar
                </Button>
              )}
            </form>
            <div className="space-y-2 rounded-lg bg-muted p-4">
              <strong>
                {network.enabled ? "Servidor activo" : "Servidor desactivado"}
              </strong>
              {network.urls.map((url) => (
                <p key={url}>
                  <code className="select-all break-all">{url}</code>
                </p>
              ))}
              {!network.urls.length && (
                <p className="text-sm">
                  Conectá la PC a tu Wi-Fi o red Ethernet privada para obtener
                  una dirección.
                </p>
              )}
            </div>
            <Field label="Clave para conectar las otras computadoras">
              <Input
                aria-label="Clave de red"
                type={showKey ? "text" : "password"}
                value={network.key}
                readOnly
                className="font-mono"
              />
            </Field>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setShowKey(!showKey)}>
                {showKey ? "Ocultar clave" : "Mostrar clave"}
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  change({ enabled: network.enabled, rotate: true })
                }
              >
                Renovar clave y desconectar clientes
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              La clave permite operar los datos compartidos. Si Windows bloquea
              la conexión, habilitá el puerto elegido solo para redes privadas
              en el firewall de esta PC. Reservá su dirección IP en el router
              para que no cambie. La base no debe copiarse ni compartirse como
              carpeta de red.
            </p>
          </>
        )
      )}
    </section>
  );
}
