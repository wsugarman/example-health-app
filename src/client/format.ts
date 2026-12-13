/** Formats an ISO date or date-time for display, for example "Nov 18, 2026". */
export function formatDate(value: string | undefined): string {
  if (!value) return "—";
  // Date-only values ("1959-04-22") would be parsed as UTC midnight and could shift a day.
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.at(-1)?.[0] ?? "")).toUpperCase();
}
