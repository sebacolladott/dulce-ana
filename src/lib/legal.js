import license from "../../LICENSE.txt?raw";
import privacy from "../../PRIVACY.txt?raw";
export { version as appVersion } from "../../package.json";

export const licenseVersion = "1.0";
export const developer = "Sebastián [Apellido]";
export const copyright = `© 2026 ${developer}. Todos los derechos reservados.`;
export const legalContact = "Correo del desarrollador pendiente de completar";

export const legalDocuments = [
  {
    title: "Licencia de uso y términos",
    filename: "LICENSE.txt",
    text: license.trim(),
  },
  {
    title: "Política de privacidad",
    filename: "PRIVACY.txt",
    text: privacy.trim(),
  },
];

const acceptanceKey = `pan-license-acceptance:${licenseVersion}`;

export function readAcceptance() {
  try {
    const record = JSON.parse(localStorage.getItem(acceptanceKey));
    if (
      record?.licenseVersion === licenseVersion &&
      typeof record.acceptedAt === "string" &&
      Number.isFinite(Date.parse(record.acceptedAt))
    )
      return record;
  } catch {
    return null;
  }
  return null;
}

export function acceptLicense() {
  const previous = readAcceptance();
  if (previous) return previous;
  const record = { licenseVersion, acceptedAt: new Date().toISOString() };
  localStorage.setItem(acceptanceKey, JSON.stringify(record));
  return record;
}
