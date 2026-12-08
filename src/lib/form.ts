import { isISODate } from "@/lib/format";

/** Standard result shape returned by every server action. */
export type ActionResult<T = unknown> = {
  ok: boolean;
  message: string;
  data?: T;
};

export const initialActionResult: ActionResult = { ok: false, message: "" };

/** Errors whose messages are safe to show to the user. */
export class AppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppError";
  }
}

export function getString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function getInt(formData: FormData, key: string): number | null {
  const raw = getString(formData, key);
  if (raw === "") return null;
  const value = Number(raw);
  return Number.isInteger(value) ? value : null;
}

export function getMoneyCents(formData: FormData, key: string): number | null {
  const raw = getString(formData, key);
  if (raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

export function getDate(formData: FormData, key: string): string | null {
  const raw = getString(formData, key);
  return isISODate(raw) ? raw : null;
}

export function getCheckbox(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true";
}

const PG_MESSAGES: Record<string, string> = {
  "23505": "That value already exists. Please use something unique.",
  "23503": "This record is linked to other data and cannot be changed.",
  "23514": "One of the values is outside the allowed range.",
  "22P02": "One of the values has an invalid format.",
  "22003": "One of the numbers is too large.",
};

function getPgErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const direct = (error as { code?: unknown }).code;
  if (typeof direct === "string") return direct;
  const cause = (error as { cause?: unknown }).cause;
  if (typeof cause === "object" && cause !== null) {
    const nested = (cause as { code?: unknown }).code;
    if (typeof nested === "string") return nested;
  }
  return undefined;
}

/** Converts any thrown error into a safe ActionResult. */
export function errorResult<T = unknown>(error: unknown): ActionResult<T> {
  if (error instanceof AppError) {
    return { ok: false, message: error.message };
  }
  console.error(error);
  const code = getPgErrorCode(error);
  return {
    ok: false,
    message: (code && PG_MESSAGES[code]) || "Something went wrong. Please try again.",
  };
}
