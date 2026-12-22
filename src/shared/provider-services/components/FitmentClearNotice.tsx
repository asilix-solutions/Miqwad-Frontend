/**
 * @file FitmentClearNotice.tsx
 * Tells the provider that an emptied brand/model/year list can't be saved yet
 * (see `lib/fitmentClearing.ts`) and offers one click to put it back.
 */
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, RotateCcw } from "lucide-react";
import type { FitmentList } from "../lib/fitmentClearing";

interface Props {
  cleared: FitmentList[];
  onRestore: () => void;
  disabled?: boolean;
  ref?: Ref<HTMLDivElement>;
}

export function FitmentClearNotice({ cleared, onRestore, disabled, ref }: Props) {
  const { t } = useTranslation();
  if (cleared.length === 0) return null;

  return (
    <div
      ref={ref}
      role="alert"
      className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-warning-500)] bg-[var(--color-warning-50)] px-4 py-3"
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning-500)]"
        aria-hidden
      />
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-semibold text-[var(--color-ink-body)]">
          {t("providerService.fitment.clearBlocked.title")}
        </p>
        {cleared.map((list) => (
          <p key={list} className="text-xs text-[var(--color-ink-secondary)]">
            {t(`providerService.fitment.clearBlocked.${list}`)}
          </p>
        ))}
        <button
          type="button"
          onClick={onRestore}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[var(--color-brand-orange)] hover:text-[var(--color-brand-orange-hover)] disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          {t("providerService.fitment.clearBlocked.restore")}
        </button>
      </div>
    </div>
  );
}
