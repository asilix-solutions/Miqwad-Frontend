/**
 * @file ProfileSection.tsx
 *
 * Compact building blocks for the dealer profile: a titled section card and
 * a label/value field. Values are plain text by default; numbers, IBANs and
 * e-mails pass `ltr` so they read left-to-right inside Arabic text, and
 * `copyable` adds a small copy button for values the dealer shares often.
 */

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy } from "lucide-react";
import { ProviderCard } from "@shared/provider-ui";
import { cn } from "@shared/lib/utils";

interface ProfileSectionProps {
  icon: ReactNode;
  title: string;
  /** Inline-end slot next to the title (a status pill or a small action). */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function ProfileSection({
  icon,
  title,
  aside,
  children,
  className,
  style,
}: ProfileSectionProps) {
  return (
    <ProviderCard as="section" className={cn("p-5", className)} style={style}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-brand-50)] text-[var(--color-brand-orange)]"
            aria-hidden
          >
            {icon}
          </span>
          <h2 className="truncate text-sm font-semibold text-[var(--color-ink-body)]">{title}</h2>
        </div>
        {aside}
      </div>
      {children}
    </ProviderCard>
  );
}

interface ProfileFieldProps {
  label: string;
  value: string | null | undefined;
  /** Left-to-right value (digits, IBAN, e-mail) — isolated with <bdi>. */
  ltr?: boolean;
  /** Adds a copy button (only when there is a value). */
  copyable?: boolean;
  /** Shown instead of "—" for optional fields the dealer left empty. */
  emptyLabel?: string;
  className?: string;
}

export function ProfileField({
  label,
  value,
  ltr,
  copyable,
  emptyLabel,
  className,
}: ProfileFieldProps) {
  const hasValue = !!value && value.trim() !== "";
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs text-[var(--color-muted)]">{label}</dt>
      <dd className="mt-1 flex min-w-0 items-center gap-1.5 text-sm font-medium text-[var(--color-ink-body)]">
        {hasValue ? (
          <>
            <span className="min-w-0 break-words">
              {ltr ? (
                <bdi dir="ltr" className="tabular-nums">
                  {value}
                </bdi>
              ) : (
                value
              )}
            </span>
            {copyable && <CopyButton value={value} label={label} />}
          </>
        ) : (
          <span className="font-normal text-[var(--color-muted)]">{emptyLabel ?? "—"}</span>
        )}
      </dd>
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (typeof navigator === "undefined" || !navigator.clipboard) return null;

  const copy = () => {
    // Copy without the display spaces (IBAN is grouped in 4s on screen).
    void navigator.clipboard.writeText(value.replace(/\s+/g, "")).then(() => setCopied(true));
  };

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-xs)] text-[var(--color-muted)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-brand-orange)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]/40 focus-visible:outline-none"
      aria-label={copied ? t("dealer.profile.copied") : t("dealer.profile.copy", { label })}
      title={copied ? t("dealer.profile.copied") : t("dealer.profile.copy", { label })}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-[var(--color-success-500)]" aria-hidden />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden />
      )}
      <span className="sr-only" aria-live="polite">
        {copied ? t("dealer.profile.copied") : ""}
      </span>
    </button>
  );
}
