import { IconLabel } from "@/components/IconLabel";
import { Boxes, PanelLeft } from "lucide-react";
import { useApp } from "@/app/AppContext";
import { LockKeyhole } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { nav, operationTabs } from "@/lib/display";
import { canPage } from "@/lib/permissions";

export default function FeatureSettings() {
  const { data, hiddenFeatures, setFeatureEnabled, isFeatureRequired } =
    useApp();
  const modules = nav.filter(([id]) => id !== "settings" && canPage(data, id));

  function row([id, label, Icon]) {
    return (
      <div
        key={id}
        className="flex items-center justify-between gap-4 border-t px-4 py-3"
      >
        <span className="flex items-center gap-3 text-sm">
          <Icon size={17} aria-hidden="true" />
          <span id={`feature-${id}`}>{label}</span>
        </span>
        {isFeatureRequired(id) ? (
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            <LockKeyhole size={13} aria-hidden="true" />
            Siempre activa
          </span>
        ) : (
          <Switch
            aria-labelledby={`feature-${id}`}
            checked={!hiddenFeatures.has(id)}
            onCheckedChange={(enabled) => setFeatureEnabled(id, enabled)}
          />
        )}
      </div>
    );
  }

  return (
    <section className="@container min-w-0">
      <div className="grid items-start gap-4 @3xl:grid-cols-2">
        <div className="pan-panel">
          <h3 className="pan-section-title px-4 py-3">
            <IconLabel icon={PanelLeft}>Menú principal</IconLabel>
          </h3>
          {modules.map(row)}
        </div>
        {canPage(data, "operations") && (
          <div className="pan-panel">
            <h3 className="pan-section-title px-4 py-3">
              <IconLabel icon={Boxes}>Operaciones del negocio</IconLabel>
            </h3>
            {operationTabs.map(row)}
          </div>
        )}
      </div>
    </section>
  );
}
