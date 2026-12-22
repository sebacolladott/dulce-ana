import { CalendarCheck, FileText, Info, Mail, UserRound } from "lucide-react";
import LegalDocuments from "@/components/LegalDocuments";
import PanMark from "@/components/PanMark";
import { date } from "@/lib/display";
import {
  appVersion,
  copyright,
  developer,
  legalContact,
  readAcceptance,
} from "@/lib/legal";

export default function LegalSettings() {
  const acceptance = readAcceptance();
  const items = [
    { label: "Versión de Dulce Ana", value: appVersion, Icon: Info },
    { label: "Desarrollador", value: developer, Icon: UserRound },
    { label: "Contacto legal", value: legalContact, Icon: Mail },
  ];

  return (
    <div className="space-y-4">
      <section className="space-y-5 pan-panel pan-panel-body">
        <div className="flex items-center gap-3">
          <PanMark />
          <div>
            <h2 className="pan-section-title">
              Información de la aplicación
            </h2>
            <p className="text-sm text-muted-foreground">
              Plataforma de administración de negocios
            </p>
          </div>
        </div>
        <dl className="grid gap-2 sm:grid-cols-3">
          {items.map(({ label, value, Icon }) => (
            <div
              key={label}
              className="min-w-0 rounded-lg border border-border bg-muted/25 p-3"
            >
              <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                <Icon className="size-4 shrink-0" aria-hidden="true" /> {label}
              </dt>
              <dd className="mt-1 break-words text-sm font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">{copyright}</p>
      </section>

      <section className="space-y-4 pan-panel pan-panel-body">
        <h2 className="pan-section-title flex items-center gap-2">
          <FileText className="size-5 text-primary" aria-hidden="true" />{" "}
          Documentos legales
        </h2>
        <LegalDocuments />
        {acceptance && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarCheck
              className="size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            Licencia {acceptance.licenseVersion} aceptada en este perfil el{" "}
            {date(acceptance.acceptedAt)}.
          </p>
        )}
      </section>
    </div>
  );
}
