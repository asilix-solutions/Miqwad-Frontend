import type { ReactNode } from "react";
import { cn } from "@shared/lib/utils";

/**
 * One line of a money waterfall (label ··· amount). Lifted from the original
 * dealer dues page so the breakdown keeps the same look.
 */
export function FinanceBreakdownRow({
  label,
  value,
  hint,
  emphasis,
  tone,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  emphasis?: boolean;
  tone?: "success" | "danger" | "muted";
}) {
  const valueColor =
    tone === "success"
      ? "text-[var(--color-success-500)]"
      : tone === "danger"
        ? "text-[var(--color-danger-500)]"
        : "text-[var(--color-ink-body)]";
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <span
          className={cn(
            "flex items-center gap-1.5 text-sm",
            emphasis
              ? "font-semibold text-[var(--color-ink-body)]"
              : "text-[var(--color-ink-secondary)]",
          )}
        >
          {label}
        </span>
        {hint && <span className="mt-0.5 block text-xs text-[var(--color-muted)]">{hint}</span>}
      </div>
      <span
        className={cn("shrink-0 text-sm", emphasis ? "font-bold" : "font-semibold", valueColor)}
      >
        {value}
      </span>
    </div>
  );
}
