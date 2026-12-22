export function matchesSearch(query, ...fields) {
  const normalize = (value) =>
    String(value ?? "")
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase();
  const haystack = fields.map(normalize).join(" ");
  return normalize(query)
    .trim()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

const businessDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
});

export function dateKey(value) {
  if (!value || /^\d{4}-\d{2}-\d{2}$/.test(value)) return value || "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : businessDate.format(parsed);
}
