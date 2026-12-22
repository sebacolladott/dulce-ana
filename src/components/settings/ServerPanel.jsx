import { useEffect, useState, useRef } from "react";
import {
  Activity,
  Clock3,
  Database,
  Monitor,
  Server,
  RefreshCw,
  ArrowRight,
  TriangleAlert,
  Wifi,
  HardDrive,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/app/AppContext";
import { request } from "@/lib/api";
import { date } from "@/lib/display";
import { roleNames } from "@/lib/permissions";

function duration(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor(seconds / 3600) % 24;
  const m = Math.floor(seconds / 60) % 60;
  return d
    ? d + " d " + h + " h"
    : h
      ? h + " h " + m + " min"
      : m
        ? m + " min " + (seconds % 60) + " s"
        : seconds + " s";
}
function bytes(n) {
  const index = n >= 1024 ** 3 ? 3 : n >= 1024 ** 2 ? 2 : n >= 1024 ? 1 : 0;
  return (
    (n / 1024 ** index).toLocaleString("es-AR", { maximumFractionDigits: 2 }) +
    " " +
    ["B", "KiB", "MiB", "GiB"][index]
  );
}
const time = (iso) => new Date(iso).toLocaleTimeString("es-AR");
function useStatus() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const reload = useRef(null);
  useEffect(() => {
    let live = true,
      pending = false;
    async function load() {
      if (pending || !live) return;
      pending = true;
      setLoading(true);
      const start = performance.now();
      try {
        const value = await request("/server-status");
        if (live) {
          setStatus({
            ...value,
            elapsed: Math.round(performance.now() - start),
          });
          setError("");
        }
      } catch (e) {
        if (live) {
          setError(e.message || "Sin respuesta del servidor.");
          if ([401, 403].includes(e.status)) setStatus(null);
        }
      } finally {
        pending = false;
        if (live) setLoading(false);
      }
    }
    reload.current = load;
    const refresh = () => {
      if (!document.hidden) void load();
    };
    refresh();
    const timer = setInterval(refresh, 5000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return { status, error, loading, reload: () => reload.current?.() };
}
export default function ServerPanel() {
  const { status: s, error, loading, reload } = useStatus();
  const { setSettingsTab } = useApp();
  const [filter, setFilter] = useState("all");
  const active = s?.terminals.filter((t) => t.active).length ?? 0;
  const idle = s?.terminals.filter((t) => !t.active && t.openedAt).length ?? 0;
  const mismatch =
    s?.terminals.filter((t) => t.active && t.version && t.version !== s.version)
      .length ?? 0;
  const shown =
    s?.terminals.filter(
      (t) => filter === "all" || (filter === "open" ? !!t.openedAt : t.active),
    ) ?? [];
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary">
            <Server size={22} />
          </span>
          <div>
            <h3 className="flex items-center gap-2 font-semibold">
              <span
                className={
                  "size-2 rounded-full " +
                  (error
                    ? "bg-amber-500"
                    : s
                      ? "bg-emerald-500"
                      : "bg-muted-foreground")
                }
              />
              {error
                ? "Sin actualizar"
                : s
                  ? "Servidor en línea"
                  : "Consultando servidor…"}
            </h3>
            {s && (
              <p className="text-xs text-muted-foreground">
                Dulce Ana {s.version} · {time(s.at)} ·{" "}
                {error ? "Última lectura" : "Actualización cada 5 s"}
              </p>
            )}
          </div>
        </div>
        <Button size="sm" variant="outline" disabled={loading} onClick={reload}>
          <RefreshCw className={loading ? "animate-spin" : ""} />
          Actualizar
        </Button>
      </div>
      {error && (
        <p
          className="rounded-lg border p-3 text-sm text-destructive"
          role="alert"
        >
          {error} {s && "Los datos visibles pueden estar desactualizados."}
        </p>
      )}
      {s && (
        <>
          <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
            {[
              [Monitor, "Terminales activas", active, "Incluye esta terminal"],
              [
                Clock3,
                "Tiempo activo",
                duration(s.uptime),
                "Desde el arranque",
              ],
              [Activity, "Respuesta", s.elapsed + " ms", "Consulta completa"],
              [
                Database,
                "Base de datos",
                bytes(s.dbBytes + s.walBytes),
                "Incluye WAL · " + bytes(s.walBytes),
              ],
            ].map(([Icon, label, value, note]) => (
              <div key={label} className="rounded-xl border bg-card p-3">
                <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                  {label}
                  <Icon className="size-4 shrink-0 text-primary" />
                </div>
                <strong className="my-2 block font-heading text-xl tabular-nums">
                  {value}
                </strong>
                <div className="text-xs text-muted-foreground">{note}</div>
              </div>
            ))}
          </div>
          {(!!idle ||
            !!mismatch ||
            s.interrupted ||
            s.backup.failed ||
            s.backup.mirrorFailed ||
            s.lan.failed) && (
            <div
              className="flex gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
              role="status"
            >
              <TriangleAlert className="size-5 shrink-0" />
              <div className="space-y-1">
                {idle > 0 && (
                  <p>
                    Cajas abiertas sin actividad reciente: {idle}. Revisá la
                    conexión antes de cerrar el turno.
                  </p>
                )}
                {mismatch > 0 && (
                  <p>Terminales activas con otra versión de Dulce Ana: {mismatch}.</p>
                )}
                {s.interrupted && (
                  <p>
                    El servidor tuvo un cierre inesperado. Revisá Continuidad y
                    recuperación.
                  </p>
                )}
                {s.backup.failed && <p>Falló el respaldo automático.</p>}
                {s.backup.mirrorFailed && <p>Falló la copia secundaria.</p>}
                {s.lan.failed && <p>No se pudo iniciar la red local.</p>}
              </div>
            </div>
          )}
          <section className="overflow-hidden rounded-xl border">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3">
              <h3 className="pan-section-title">Terminales y cajas</h3>
              <div className="flex flex-wrap gap-1">
                {[
                  ["all", "Todas"],
                  ["active", "Activas"],
                  ["open", "Caja abierta"],
                ].map(([id, label]) => (
                  <Button
                    key={id}
                    size="sm"
                    variant={filter === id ? "secondary" : "ghost"}
                    aria-pressed={filter === id}
                    onClick={() => setFilter(id)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
            {!shown.length && (
              <p className="border-t p-4 text-sm text-muted-foreground">
                Sin terminales para este filtro.
              </p>
            )}
            {shown.map((t) => (
              <div
                key={t.id}
                className="grid gap-3 border-t p-4 text-sm @xl:grid-cols-[1.35fr_1fr_1fr]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="break-all">{t.name}</strong>
                    {t.current && (
                      <small className="rounded bg-secondary px-2 py-1 text-secondary-foreground">
                        Esta terminal
                      </small>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.remote === null
                      ? "Sin conexión confirmada"
                      : t.remote
                        ? "Red local · " + t.address
                        : "Equipo principal"}{" "}
                    · {t.version ? "v" + t.version : "Sin versión"}
                  </p>
                </div>
                <div>
                  <div>{t.user || "Sin usuario identificado"}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {t.role && roleNames[t.role] + " · "}
                    {t.openedAt
                      ? "Caja abierta · " + date(t.openedAt)
                      : "Sin caja abierta"}
                  </div>
                </div>
                <div>
                  <span className="inline-flex items-center gap-2">
                    <span
                      className={
                        "size-2 rounded-full " +
                        (t.active ? "bg-emerald-500" : "bg-muted-foreground")
                      }
                    />
                    {t.active ? "Activa" : "Sin actividad"}
                  </span>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.seenAt
                      ? "Última señal · " + time(t.seenAt)
                      : "Sin señal reciente"}
                  </p>
                </div>
              </div>
            ))}
            <p className="border-t bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
              Se cuentan terminales de Dulce Ana, no equipos físicos. Activa si hubo
              una consulta en los últimos {s.activeSeconds} s. Las demás se
              muestran durante {s.recentMinutes} min o mientras tengan caja
              abierta. El historial de actividad se reinicia con el servidor.
            </p>
          </section>
          <div className="grid gap-3 @2xl:grid-cols-3">
            {[
              [
                Wifi,
                "Red local",
                s.lan.enabled ? "Activa · Puerto " + s.lan.port : "Desactivada",
                "network",
              ],
              [
                HardDrive,
                "Respaldos",
                (s.backup.enabled
                  ? "Automático: " +
                    (s.backup.lastAutomatic
                      ? date(s.backup.lastAutomatic)
                      : "sin registro")
                  : "Automáticos desactivados") +
                  "\nManual: " +
                  (s.backup.lastManual
                    ? date(s.backup.lastManual)
                    : "sin registro desde 0.24") +
                  (s.backup.mirrorPending ? "\nSegunda copia en curso" : ""),
                "backups",
              ],
              [
                ShieldCheck,
                "Integridad",
                s.integrityCheckedAt
                  ? "Verificada al iniciar · " + date(s.integrityCheckedAt)
                  : "Sin registro",
                "continuity",
              ],
            ].map(([Icon, label, note, id]) => (
              <Button
                key={id}
                className="h-auto items-start justify-start gap-2 whitespace-normal p-3 text-left"
                variant="outline"
                onClick={() => setSettingsTab(id)}
              >
                <Icon className="mt-0.5 shrink-0 text-primary" />
                <span>
                  {label}
                  <small className="mt-1 block whitespace-pre-line font-normal text-muted-foreground">
                    {note}
                  </small>
                </span>
                <ArrowRight className="ml-auto shrink-0" />
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
