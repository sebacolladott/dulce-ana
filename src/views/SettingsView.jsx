import ServerPanel from "@/components/settings/ServerPanel";
import { Label } from "@/components/ui/label";
import LegalSettings from "@/components/settings/LegalSettings";
import ContinuitySettings from "@/components/settings/ContinuitySettings";
import UsersSettings from "@/components/settings/UsersSettings";
import BackupSettings from "@/components/settings/BackupSettings";
import { NativeSelect } from "@/components/ui/native-select";
import MercadoPagoSettings from "@/components/settings/MercadoPagoSettings";
import NetworkSettings from "@/components/settings/NetworkSettings";
import { Button } from "@/components/ui/button";
import ArcaSetup from "@/components/settings/ArcaSetup";
import PrinterSettings from "@/components/settings/PrinterSettings";
import { TicketSettings } from "@/components/settings/TicketSettings";
import {
  DesktopUpdates,
  desktopUpdates,
} from "@/components/settings/DesktopUpdates";
import FeatureSettings from "@/components/settings/FeatureSettings";
import { can } from "@/lib/permissions";
import { settingsTabs } from "@/lib/display";
import { request } from "@/lib/api";
import { useApp } from "@/app/AppContext";
import BusinessSettings from "@/views/BusinessSettings";
import AppearanceSettings from "@/components/settings/AppearanceSettings";
const sectionDescriptions = {
  features:
    "Elegí qué funciones opcionales aparecen para tu usuario en este equipo.",
  negocio:
    "Editá los datos comerciales y fiscales que usa Dulce Ana en tus comprobantes.",
  appearance: "Elegí el tema y el color de Dulce Ana en este equipo.",
  connection:
    "Configurá el ambiente y el certificado para emitir comprobantes con ARCA.",
  printing: "Elegí las impresoras para tickets y comandas.",
  tickets:
    "Editá los diseños de tickets internos y facturas ARCA. Las reimpresiones conservan el original.",
  "mercado-pago":
    "Configurá QR dinámico y Point para cobrar desde Punto de venta.",
  server: "Consultá el estado del servicio y la actividad de las terminales del negocio.",
  network:
    "Conectá terminales y compartí los datos del negocio en la red local.",
  backups: "Creá copias de seguridad, programá respaldos o restaurá una copia.",
  continuity:
    "Revisá el estado de los datos y las tareas pendientes después de una interrupción.",
  users:
    "Administrá el acceso por PIN, los roles y la actividad de los usuarios.",
  updates: "Consultá e instalá nuevas versiones de Dulce Ana.",
  legal: "Consultá la versión, la licencia y la política de privacidad de Dulce Ana.",
};

export default function SettingsView({ updates }) {
  const {
    settingsTab: requestedTab,
    setSettingsTab,
    theme,
    setTheme,
    data,
    refresh,
    notify,
    busy,
    run,
    print,
  } = useApp();
  const tabs = settingsTabs.filter(
    ([id]) =>
      id === "features" ||
      (can(data, "admin") && (id !== "updates" || desktopUpdates)),
  );
  const [settingsTab, title, SectionIcon] =
    tabs.find(([id]) => id === requestedTab) ?? tabs[0];
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[210px_minmax(0,1fr)]">
      <Label className="space-y-2 lg:hidden">
        <span className="text-xs font-medium text-muted-foreground">
          Sección de configuración
        </span>
        <NativeSelect
          value={settingsTab}
          onChange={(e) => setSettingsTab(e.target.value)}
        >
          {tabs.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </Label>
      <nav
        aria-label="Secciones de configuración"
        className="sticky top-20 hidden space-y-1 pan-panel p-2 lg:block"
      >
        <p className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Configuración
        </p>
        {tabs.map(([id, label, Icon]) => (
          <Button
            key={id}
            aria-current={settingsTab === id ? "page" : undefined}
            className="pan-section-nav-item justify-start"
            onClick={() => setSettingsTab(id)}
            variant="ghost"
          >
            <Icon size={17} className="shrink-0" />
            {label}
          </Button>
        ))}
      </nav>
      <section
        aria-labelledby="settings-section-title"
        className="min-w-0 space-y-4"
      >
        <header className="pan-panel pan-panel-body flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg border bg-muted text-primary">
            <SectionIcon aria-hidden="true" size={20} />
          </span>
          <div className="min-w-0">
            <h2
              id="settings-section-title"
              className="font-heading text-lg font-semibold leading-tight tracking-tight"
            >
              {title}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {sectionDescriptions[settingsTab]}
            </p>
          </div>
        </header>
        <div className="settings-content @container min-w-0 space-y-4">
          {desktopUpdates && settingsTab === "updates" && (
            <DesktopUpdates updates={updates} operationInProgress={busy} />
          )}
          {settingsTab === "features" && <FeatureSettings />}
          {settingsTab === "continuity" && <ContinuitySettings />}
          {settingsTab === "legal" && <LegalSettings />}
          {settingsTab === "users" && <UsersSettings />}
          {settingsTab === "mercado-pago" && <MercadoPagoSettings />}
          {settingsTab === "server" && <ServerPanel />}
          {settingsTab === "network" && <NetworkSettings />}
          {settingsTab === "backups" && <BackupSettings />}
          {settingsTab === "negocio" && <BusinessSettings />}
          {settingsTab === "appearance" && (
            <AppearanceSettings theme={theme} setTheme={setTheme} />
          )}
          {settingsTab === "connection" && (
            <ArcaSetup
              data={data}
              request={request}
              refresh={refresh}
              notify={notify}
              busy={busy}
              run={run}
            />
          )}
          {settingsTab === "printing" && (
            <PrinterSettings
              settings={data.printing}
              request={request}
              refresh={refresh}
              run={run}
              notify={notify}
              busy={busy}
            />
          )}
          {settingsTab === "tickets" && data.ticket && (
            <TicketSettings
              designs={data.ticketDesigns}
              presets={data.ticketPresets ?? []}
              terminalId={data.terminalId}
              settings={data.ticket}
              config={data.config}
              request={request}
              refresh={refresh}
              run={run}
              notify={notify}
              busy={busy}
              print={print}
            />
          )}
        </div>
      </section>
    </div>
  );
}

