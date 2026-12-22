import { useEffect, useState } from "react";
import { ArrowRight, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import LegalDocuments from "@/components/LegalDocuments";
import { acceptLicense, licenseVersion, readAcceptance } from "@/lib/legal";

export default function LicenseGate({ children }) {
  const [acceptance, setAcceptance] = useState(readAcceptance);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const refreshAcceptance = () => setAcceptance(readAcceptance());
    window.addEventListener("storage", refreshAcceptance);
    return () => window.removeEventListener("storage", refreshAcceptance);
  }, []);

  if (acceptance) return children;

  function confirm(event) {
    event.preventDefault();
    if (!checked) return;
    try {
      setAcceptance(acceptLicense());
    } catch {
      setError(
        "Dulce Ana no pudo guardar la aceptación. Verificá que la app o el navegador pueda guardar datos y volvé a intentarlo.",
      );
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 p-4 sm:p-6">
      <form
        onSubmit={confirm}
        className="w-full max-w-2xl space-y-5 rounded-2xl border border-border bg-background p-5 shadow-sm sm:p-7"
      >
        <div className="flex items-start gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
            <Scale className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-heading text-xl font-bold">
              Licencia de uso de Dulce Ana
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Leé la licencia {licenseVersion} y la política de privacidad antes
              de continuar.
            </p>
          </div>
        </div>
        <LegalDocuments />
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            required
            checked={checked}
            className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-ring"
            onChange={(event) => setChecked(event.target.checked)}
          />
          <span>
            Acepto la licencia de uso y los términos y condiciones de Dulce Ana. Leí
            la política de privacidad.
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <Button type="submit" disabled={!checked}>
            Aceptar y continuar <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      </form>
    </main>
  );
}
