/**
 * @file ProviderServiceSaveErrorBanner.tsx
 * Why an offering was not saved, shown inside the form so the entered data
 * stays in view. Scrolls itself into view because the save button sits in the
 * dialog footer, away from the top of a long form.
 */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle } from "lucide-react";
import type { ProviderServiceSaveError } from "../lib/saveError";

export function ProviderServiceSaveErrorBanner({ error }: { error: ProviderServiceSaveError }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center" });
  }, [error]);

  const lines = error.messages.length > 0 ? error.messages : [t(error.fallbackKey)];

  return (
    <div
      ref={ref}
      role="alert"
      className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-danger-500)] bg-[var(--color-danger-50)] px-4 py-3 text-[var(--color-danger-500)]"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-semibold">{t(error.titleKey)}</p>
        {lines.map((line) => (
          <p key={line} dir="auto" className="text-xs break-words">
            {line}
          </p>
        ))}
      </div>
    </div>
  );
}
