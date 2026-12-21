/**
 * @file invoiceKind.ts
 * @description One place that turns the wire `invoiceType` into a ZATCA kind.
 * See `InvoiceType` in ../types for why 1 = simplified; anything else that is
 * not recognised stays "unknown" so the UI never guesses a tax label.
 */
import type { InvoiceType } from "../types";

export type InvoiceKind = "simplified" | "standard" | "unknown";

export function toInvoiceKind(value: InvoiceType | null | undefined): InvoiceKind {
  if (value === 1 || value === "Simplified") return "simplified";
  if (value === 2 || value === "Standard") return "standard";
  return "unknown";
}
