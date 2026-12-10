/**
 * @file Shared class names and helpers for auth signup fields (kept apart
 * from RegisterField.tsx so that file exports components only).
 */

import type { FieldError } from "react-hook-form";

export const registerInputClass =
  "bg-white border-0 rounded-[var(--radius-md)] h-[var(--size-input-h)] px-[var(--space-4)] txt-body font-main text-[#0F1222] placeholder:text-[#7A7E95] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-orange)]/20 transition-all duration-200 w-full";

/** Extra ring on an invalid field so the error is not conveyed by text alone. */
export const registerInputInvalidClass = "ring-1 ring-[#E3460F]/40";

/**
 * Zod messages are i18n keys; server-sourced errors (`type: "server"`) are
 * already-localized backend text and are returned verbatim (running them
 * through t() could mangle "." / ":").
 */
export function registerFieldErrorText(error: FieldError | undefined, t: (key: string) => string) {
  if (!error?.message) return undefined;
  return error.type === "server" ? error.message : t(error.message);
}

/** aria props tying an input to its RegisterField hint/error. */
export function registerFieldAria(id: string, error: FieldError | undefined, hasHint = false) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hasHint ? `${id}-hint` : undefined,
  } as const;
}
