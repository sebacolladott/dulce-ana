import { Bell, ChevronRight } from "lucide-react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/permissions";
import { useApp } from "@/app/AppContext";

export default function Notifications({ updates }) {
  const { data, go, setSettingsTab } = useApp();
  const notices = [];
  if (can(data, "admin")) {
    if (data.recovery?.interrupted || data.recovery?.backupError) {
      notices.push({
        tab: "continuity",
        title: "Revisá la recuperación",
        detail:
          data.recovery.interrupted && data.recovery.backupError
            ? "Se detectó una interrupción y un problema con los respaldos."
            : data.recovery.interrupted
              ? "Dulce Ana detectó una interrupción sin revisar."
              : "Un respaldo necesita revisión.",
      });
    }
    if (!data.auth?.enabled) {
      notices.push({
        tab: "users",
        title: "Activá los usuarios",
        detail: "Creá la cuenta administradora y asigná permisos.",
      });
    }
    if (data.arca && !data.arca.configured) {
      notices.push({
        tab: "connection",
        title: "Configurá la conexión con ARCA",
        detail: "Revisá las credenciales para emitir comprobantes fiscales.",
      });
    }
    if (updates?.status === "available") {
      notices.push({
        tab: "updates",
        title: `Dulce Ana ${updates.version} disponible`,
        detail:
          "Revisá la nueva versión e instalala cuando termines de operar.",
      });
    }
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            size="icon-sm"
            variant="ghost"
            className="relative shrink-0"
          />
        }
        aria-label={
          notices.length
            ? `Notificaciones (${notices.length} pendientes)`
            : "Notificaciones"
        }
        title="Notificaciones"
      >
        <Bell size={19} aria-hidden="true" />
        {notices.length > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-button-primary text-[10px] font-semibold text-button-primary-foreground"
          >
            {notices.length}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        aria-labelledby="pan-notifications-title"
        align="end"
        sideOffset={8}
        className="z-50 w-80 max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-background text-foreground shadow-lg outline-none print:hidden p-0 gap-0"
      >
        <h2
          id="pan-notifications-title"
          className="border-b border-border px-4 py-3 text-sm font-semibold"
        >
          Notificaciones
        </h2>
        {notices.length ? (
          <ul className="max-h-[50dvh] divide-y divide-border overflow-y-auto">
            {notices.map(({ tab, title, detail }) => (
              <li key={tab}>
                <PopoverPrimitive.Close
                  type="button"
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  onClick={() => {
                    go("settings");
                    setSettingsTab(tab);
                  }}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {detail}
                    </span>
                  </span>
                  <ChevronRight
                    size={16}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                </PopoverPrimitive.Close>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-5 text-sm text-muted-foreground">
            No hay avisos pendientes.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
