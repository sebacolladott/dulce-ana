import { useEffect, useState } from "react";
import { ShieldCheck, RefreshCw, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/app/AppContext";
import { request } from "@/lib/api";
import { date } from "@/lib/display";
export default function ContinuitySettings() {
  const { run, busy, setSettingsTab, go, canOpenPage } = useApp();
  const [state, setState] = useState(null),
    [backups, setBackups] = useState(null),
    [error, setError] = useState("");
  const load = async () => {
    const [s, b] = await Promise.all([
      request("/continuity"),
      request("/backups"),
    ]);
    setState(s);
    setBackups(b);
    setError("");
  };
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);
  if (!state)
    return (
      <div className="pan-panel pan-panel-body">
        <p>{error || "Revisando continuidad…"}</p>
        <Button variant="outline" onClick={() => run(load)}>
          <RefreshCw aria-hidden="true" /> Reintentar
        </Button>
      </div>
    );
  const interrupted =
    state.lastInterruption &&
    (!state.acknowledgedAt || state.lastInterruption > state.acknowledgedAt);
  const latest = backups?.copies?.[0];
  const stale =
    !backups?.settings?.lastAutomatic ||
    Date.now() - Date.parse(backups.settings.lastAutomatic) >
      backups.settings.intervalHours * 3600000 + 120000;
  return (
    <div className="space-y-4">
      <section className="space-y-4 pan-panel pan-panel-body">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="pan-section-title flex items-center gap-2">
            <ShieldCheck size={21} />
            Estado del negocio
          </h3>
          <Button variant="outline" disabled={busy} onClick={() => run(load)}>
            <RefreshCw size={15} />
            Actualizar
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Revisá las operaciones pendientes y comprobá que tus copias se puedan
          recuperar antes de necesitarlas.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">
              Integridad al iniciar
            </p>
            <strong>Verificada</strong>
            <p className="text-xs">{date(state.integrityCheckedAt)}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">
              Operaciones a revisar
            </p>
            <strong>
              {state.pendingSales.length} comprobantes ·{" "}
              {state.uncertainPrints.length} impresiones
            </strong>
            <p className="text-xs">{state.openShifts} caja(s) abierta(s)</p>
          </div>
        </div>
        {interrupted && (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
          >
            <p className="flex gap-2 font-semibold">
              <AlertTriangle size={17} />
              Se detectó un cierre inesperado
            </p>
            <p>
              La base pasó la comprobación de integridad. Revisá caja,
              comprobantes pendientes y cola de Windows antes de repetir una
              operación.
            </p>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await request("/continuity/acknowledge", {});
                  await load();
                })
              }
            >
              Marcar aviso como revisado
            </Button>
          </div>
        )}
        {!!state.pendingSales.length && (
          <div className="space-y-2 rounded-lg border p-3 text-sm">
            <p>
              No vuelvas a emitir los comprobantes pendientes. Consultá su
              resultado desde Comprobantes.
            </p>
            {state.pendingSales.slice(0, 10).map((s) => (
              <p key={s.id} className="break-all text-xs">
                {s.id} · {s.environment} · {date(s.createdAt)}
              </p>
            ))}
            {canOpenPage("invoices") && (
              <Button variant="outline" onClick={() => go("invoices")}>
                Ir a comprobantes
              </Button>
            )}
          </div>
        )}
        {!!state.uncertainPrints.length && (
          <div className="space-y-2 rounded-lg border p-3">
            <p className="text-sm">
              Estas impresiones no se reenvían automáticamente. Revisá primero
              el papel y la cola de Windows.
            </p>
            {state.uncertainPrints.slice(0, 10).map((j) => (
              <p key={j.id} className="break-all text-xs">
                {j.printer} · {date(j.createdAt)} · {j.id}
              </p>
            ))}
          </div>
        )}
      </section>
      <section className="space-y-3 pan-panel pan-panel-body">
        <h3 className="pan-section-title">Copias que se pueden recuperar</h3>
        {backups?.managed ? (
          <>
            <p className="text-sm">
              Copias automáticas:{" "}
              {backups.settings.enabled
                ? `cada ${backups.settings.intervalHours} hora(s)`
                : "desactivadas"}
              . Última:{" "}
              {backups.settings.lastAutomatic
                ? date(backups.settings.lastAutomatic)
                : "sin copia automática"}
              .
            </p>
            {(!backups.settings.enabled ||
              stale ||
              backups.settings.lastError) && (
              <p role="alert" className="text-sm text-destructive">
                {backups.settings.lastError ||
                  "La protección automática está desactivada o hay una copia vencida. Revisá los respaldos."}
              </p>
            )}
            <p className="text-sm">
              Segunda ubicación:{" "}
              {backups.settings.mirrorFolder || "sin configurar"}
            </p>
            {backups.settings.lastMirrorPending && (
              <p className="text-sm">
                Segunda copia en curso. Actualizá para comprobar el resultado.
              </p>
            )}
            {backups.settings.lastMirrorError && (
              <p role="alert" className="text-sm text-destructive">
                Falló la segunda copia: {backups.settings.lastMirrorError}. La
                copia principal se conserva.
              </p>
            )}
            {backups.verification && (
              <p
                className={`text-sm ${backups.verification.ok ? "text-muted-foreground" : "text-destructive"}`}
              >
                Última prueba: {date(backups.verification.verifiedAt)} ·{" "}
                {backups.verification.ok
                  ? `${backups.verification.records} registros recuperados en una base aislada`
                  : backups.verification.error}
                .{" "}
                {backups.verification.name !== latest?.name
                  ? "La última copia todavía no fue probada."
                  : ""}
              </p>
            )}
            <Button
              disabled={busy || !latest}
              onClick={() =>
                run(async () => {
                  await request("/backups/verify", { name: latest.name });
                  await load();
                })
              }
            >
              Probar recuperación de la última copia
            </Button>
            <p className="text-xs text-muted-foreground">
              Valida el archivo, reconstruye una base de prueba y compara sus
              registros. No modifica tu negocio, no imprime ni contacta a ARCA.
            </p>
          </>
        ) : (
          <p className="text-sm">
            Las copias se administran en la PC servidor.
          </p>
        )}
        <Button variant="outline" onClick={() => setSettingsTab("backups")}>
          Configurar respaldos o restaurar
        </Button>
      </section>
      <section className="space-y-3 pan-panel pan-panel-body">
        <h3 className="pan-section-title">Ante una interrupción</h3>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>
            Comprobá la alimentación, la red y que el servidor de Dulce Ana siga en
            ejecución. Las terminales deben esperar la reconexión.
          </li>
          <li>
            Al reconectar, revisá las últimas ventas antes de repetir un cobro.
            No uses una base local alternativa para continuar la misma caja.
          </li>
          <li>
            Si necesitás restaurar, preservá los archivos actuales y revisá la
            copia desde Respaldos. La restauración requiere caja cerrada y
            facturas pendientes resueltas.
          </li>
          <li>
            Guardá una segunda copia en otro disco o equipo y probá su
            recuperación periódicamente. Una segunda carpeta en el mismo disco
            no protege de su rotura.
          </li>
        </ol>
        <p className="text-xs text-muted-foreground">
          La app instalada intenta reiniciar su servicio hasta cinco veces. Si
          no arranca, conservá la carpeta de datos y revisá backend.log. No
          borres la base. El tiempo de recuperación depende del equipo y de la
          disponibilidad de las copias.
        </p>
      </section>
    </div>
  );
}
