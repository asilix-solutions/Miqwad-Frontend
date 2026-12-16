import type { StockStatusKey } from "../types";

/** Dot / bar colour per stock status, shared by badges and the summary bar so colours match. */
export const STATUS_DOT: Record<StockStatusKey, string> = {
  inStock: "bg-[var(--color-success-500)]",
  lowStock: "bg-[var(--color-warning-500)]",
  outOfStock: "bg-[var(--color-danger-500)]",
};
