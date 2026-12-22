import { useSyncExternalStore } from "react";
import { getColor, subscribeTheme } from "@/lib/theme";
import { colorTokens } from "@/lib/colors";
import ColorSettings from "./ColorSettings";
import {
  Check,
  Moon,
  Sun,
  Monitor,
  Keyboard,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
const themes = [
  {
    id: "light",
    label: "Claro",
    description: "Una superficie luminosa y limpia.",
    Icon: Sun,
  },
  {
    id: "dark",
    label: "Oscuro",
    description: "Menos brillo para los turnos de noche.",
    Icon: Moon,
  },
  {
    id: "system",
    label: "Sistema",
    description: "Se adapta al tema de tu equipo.",
    Icon: Monitor,
  },
];
function ThemePreview({ dark = false }) {
  const color = useSyncExternalStore(subscribeTheme, getColor);
  const palette = colorTokens(color, dark);
  return (
    <div
      aria-hidden="true"
      className={`flex h-24 overflow-hidden rounded-lg border shadow-sm ${dark ? "border-[#39463d] bg-[#151b17]" : "border-[#dfe6dc] bg-[#f5f7f2]"}`}
    >
      <div
        className={`w-10 shrink-0 space-y-2 border-r p-2 ${dark ? "border-[#39463d] bg-[#1c251f]" : "border-[#dfe6dc] bg-white"}`}
      >
        <div
          style={{ backgroundColor: palette.primary }}
          className={`mb-4 size-4 rounded-md ${dark ? "bg-[#82c99b]" : "bg-[#28664a]"}`}
        />
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={`h-1.5 rounded ${dark ? "bg-[#39463d]" : "bg-[#dfe6dc]"}`}
          />
        ))}
      </div>
      <div className="min-w-0 flex-1 space-y-2 p-2">
        <div
          className={`h-2 w-1/2 rounded ${dark ? "bg-[#a4b2a7]" : "bg-[#68775f]"}`}
        />
        <div className="grid grid-cols-2 gap-2">
          {[0, 1].map((i) => (
            <div
              key={i}
              className={`h-7 rounded-md border ${dark ? "border-[#39463d] bg-[#222b25]" : "border-[#dfe6dc] bg-white"}`}
            />
          ))}
        </div>
        <div
          style={{ backgroundColor: palette.primary }}
          className={`h-5 w-2/3 rounded ${dark ? "bg-[#82c99b]" : "bg-[#28664a]"}`}
        />
      </div>
    </div>
  );
}
export default function AppearanceSettings({ theme, setTheme }) {
  const active = themes.find((t) => t.id === theme) || themes[0];
  return (
    <section className="overflow-hidden pan-panel">
      <div className="space-y-4 pan-panel-body">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="pan-section-title">Tema de la interfaz</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              El tema se aplica al instante en este dispositivo.
            </p>
          </div>
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
          >
            <CheckCircle2 size={13} /> {active.label} seleccionado
          </span>
        </div>
        <div
          role="group"
          aria-label="Tema de la interfaz"
          className="grid gap-3 sm:grid-cols-3"
        >
          {themes.map(({ id, label, description, Icon }, index) => (
            <Button
              key={id}
              type="button"
              variant="outline"
              aria-pressed={theme === id}
              onClick={() => setTheme(id)}
              onKeyDown={(event) => {
                if (
                  ![
                    "ArrowLeft",
                    "ArrowRight",
                    "ArrowUp",
                    "ArrowDown",
                    "Home",
                    "End",
                  ].includes(event.key)
                )
                  return;
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? 2
                      : (index +
                          (["ArrowLeft", "ArrowUp"].includes(event.key)
                            ? -1
                            : 1) +
                          3) %
                        3;
                setTheme(themes[next].id);
                const buttons =
                  event.currentTarget.parentElement.querySelectorAll("button");
                buttons.item(next).focus();
              }}
              className={`group h-auto min-w-0 flex-col items-stretch gap-3 whitespace-normal rounded-xl border-2 p-3 text-left shadow-none ${theme === id ? "border-primary bg-primary/5 hover:bg-primary/5" : "border-border bg-background hover:border-primary/40 hover:bg-muted/40"}`}
            >
              {id === "system" ? (
                <div className="relative overflow-hidden rounded-lg">
                  <ThemePreview />
                  <div className="absolute inset-0 [clip-path:polygon(50%_0,100%_0,100%_100%,50%_100%)]">
                    <ThemePreview dark />
                  </div>
                </div>
              ) : (
                <ThemePreview dark={id === "dark"} />
              )}
              <span className="flex items-center gap-2">
                <Icon size={16} className="text-primary" />
                <span className="flex-1 font-semibold">{label}</span>
                <span
                  className={`grid size-5 place-items-center rounded-full border ${theme === id ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}
                >
                  {theme === id && <Check size={12} />}
                </span>
              </span>
              <span className="min-h-9 text-xs font-normal leading-relaxed text-muted-foreground">
                {description}
              </span>
            </Button>
          ))}
        </div>
        <ColorSettings />
        <p className="text-xs text-muted-foreground">
          Se guarda en este equipo. Los tickets y las comandas conservan fondo
          blanco y texto negro.
        </p>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Keyboard size={15} />
          Tab para navegar · Flechas para cambiar de tema
        </p>
      </div>
    </section>
  );
}
