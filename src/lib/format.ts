export const CURRENCY = "ETB";

const moneyFormatter = new Intl.NumberFormat("en-ET", { style: "currency", currency: CURRENCY });

/** Formats integer cents as a currency string, e.g. 1250 -> "$12.50". */
export function formatMoney(cents: number | null | undefined): string {
  return moneyFormatter.format((cents ?? 0) / 100);
}

/** Converts integer cents to a plain decimal string for inputs, e.g. 1250 -> "12.50". */
export function centsToInput(cents: number | null | undefined): string {
  return ((cents ?? 0) / 100).toFixed(2);
}

/** Parses a user-entered money string ("12.5", "$12") into integer cents. Invalid input becomes 0. */
export function parseMoneyInput(value: string): number {
  const cleaned = value.replace(/[^0-9.]/g, "");
  const amount = Number.parseFloat(cleaned);
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;
}

/** Returns the local calendar date of a Date as YYYY-MM-DD. */
export function toISODate(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function isISODate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(`${value}T00:00:00`) : value;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

/** Academic years start in August, e.g. "2025-2026". */
export function currentAcademicYear(date: Date = new Date()): string {
  const startYear = date.getMonth() >= 7 ? date.getFullYear() : date.getFullYear() - 1;
  return `${startYear}-${startYear + 1}`;
}

export function fullName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`;
}

export function percentage(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}
