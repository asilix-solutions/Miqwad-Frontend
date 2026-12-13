import { useId } from "react";
import { Check } from "lucide-react";
import { cn } from "@shared/lib/utils";

export interface FinanceChoiceOption<T extends number> {
  value: T;
  label: string;
}

interface FinanceChoiceChipsProps<T extends number> {
  label: string;
  allLabel: string;
  options: readonly FinanceChoiceOption<T>[];
  /** Selected values; empty = all. */
  value: readonly T[];
  onChange: (next: T[]) => void;
  disabled?: boolean;
  className?: string;
}

const CHIP = [
  "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border ps-3 pe-3 text-sm",
  "transition-colors duration-[var(--dur-fast)] outline-none",
  "focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]/30",
  "disabled:cursor-not-allowed disabled:opacity-50",
].join(" ");
const CHIP_ON =
  "border-[var(--color-brand-orange)] bg-[var(--color-brand-50)] font-semibold text-[var(--color-brand-700)]";
const CHIP_OFF =
  "border-[var(--color-divider)] bg-[var(--color-surface)] font-medium text-[var(--color-muted)] hover:border-[var(--color-brand-200)] hover:text-[var(--color-ink-body)]";

/**
 * Multi-select as toggle chips, for short fixed lists (sale statuses,
 * transaction types). "All" is on when nothing is selected; picking every
 * value folds back to "All", so there is one way to say "no filter".
 */
export function FinanceChoiceChips<T extends number>({
  label,
  allLabel,
  options,
  value,
  onChange,
  disabled,
  className,
}: FinanceChoiceChipsProps<T>) {
  const labelId = useId();
  const selected = new Set(value);
  const allOn = selected.size === 0;

  const toggle = (option: T) => {
    const next = new Set(selected);
    if (next.has(option)) next.delete(option);
    else next.add(option);
    const ordered = options.map((item) => item.value).filter((item) => next.has(item));
    onChange(ordered.length === options.length ? [] : ordered);
  };

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <span id={labelId} className="text-sm font-medium text-[var(--color-ink-body)]">
        {label}
      </span>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={allOn}
          disabled={disabled}
          onClick={() => onChange([])}
          className={cn(CHIP, allOn ? CHIP_ON : CHIP_OFF)}
        >
          {allOn && <Check aria-hidden className="size-3.5" />}
          {allLabel}
        </button>
        {options.map((option) => {
          const on = selected.has(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => toggle(option.value)}
              className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)}
            >
              {on && <Check aria-hidden className="size-3.5" />}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
