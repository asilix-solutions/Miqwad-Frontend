/** The drawn checkbox of a row. The row itself is the control and carries the state. */
import { Check, Minus } from "lucide-react";
import { cn } from "@shared/lib/utils";
import type { PickState } from "../lib/bulkRemove";

export function PickBox({ state }: { state: PickState }) {
  const Icon = state === "mixed" ? Minus : Check;
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-[5px] border-2 transition-colors motion-reduce:transition-none",
        state
          ? "border-[var(--color-brand-blue)] bg-[var(--color-brand-blue)] text-white"
          : "border-[var(--color-muted-2)] bg-[var(--color-surface)]",
      )}
    >
      {state && <Icon className="size-3.5" strokeWidth={3} />}
    </span>
  );
}
