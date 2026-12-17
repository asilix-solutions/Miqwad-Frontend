/**
 * @file SaudiMobileInput.tsx
 *
 * Saudi mobile field with a fixed "+966" country code. The user types (or
 * pastes) the number in any common form; the value kept is always the local
 * digits (`5XXXXXXXX`) — +966 / 966 / 00966 prefixes, a leading 0, spaces and
 * Arabic-Indic digits are removed as they arrive. Styled like ProviderInput.
 */

import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "@shared/lib/utils";
import { toLocalSaudiMobile } from "../lib/saudiPhone";

interface SaudiMobileInputProps extends Omit<
  ComponentPropsWithoutRef<"input">,
  "value" | "onChange" | "type"
> {
  id: string;
  label: string;
  value: string;
  onValueChange: (localDigits: string) => void;
  hint?: string;
  error?: string;
}

export const SaudiMobileInput = forwardRef<HTMLInputElement, SaudiMobileInputProps>(
  ({ id, label, value, onValueChange, hint, error, className, ...rest }, ref) => {
    const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium text-[var(--color-ink-body)]">
          {label}
        </label>
        <div
          dir="ltr"
          className={cn(
            "flex h-[var(--size-input-h)] items-center gap-3 rounded-[var(--radius-md)] border bg-[var(--color-surface)] px-3",
            "transition-[border-color,box-shadow] duration-[var(--dur-fast)]",
            error
              ? "border-[var(--color-danger-500)] focus-within:ring-2 focus-within:ring-[var(--color-danger-500)]/20"
              : "border-[var(--color-divider)] focus-within:border-[var(--color-brand-orange)] focus-within:ring-2 focus-within:ring-[var(--color-brand-orange)]/20",
            className,
          )}
        >
          <span className="shrink-0 text-sm font-semibold text-[var(--color-ink-body)]">+966</span>
          <span className="h-6 w-px shrink-0 bg-[var(--color-divider)]" aria-hidden />
          <input
            ref={ref}
            id={id}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="5XXXXXXXX"
            maxLength={16}
            value={value}
            onChange={(e) => onValueChange(toLocalSaudiMobile(e.target.value).slice(0, 9))}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className="min-w-0 flex-1 border-0 bg-transparent text-sm text-[var(--color-ink-body)] tabular-nums outline-none placeholder:text-[var(--color-muted)]"
            {...rest}
          />
        </div>
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-xs text-[var(--color-danger-500)]">
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-xs text-[var(--color-muted)]">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
SaudiMobileInput.displayName = "SaudiMobileInput";
