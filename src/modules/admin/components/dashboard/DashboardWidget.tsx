import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { cn } from "@shared/lib/utils";

interface DashboardWidgetProps {
  title: string;
  /** Short line under the title. */
  hint?: string;
  /** The section behind the widget; adds a "View all" link. */
  to?: string;
  className?: string;
  children: ReactNode;
}

/** Card shell shared by the dashboard's lists and charts. */
export function DashboardWidget({ title, hint, to, className, children }: DashboardWidgetProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const linkId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex min-w-0 flex-col rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-1)]",
        className,
      )}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2
            id={titleId}
            className="text-base font-[var(--font-main)] font-semibold text-[var(--color-ink-body)]"
          >
            {title}
          </h2>
          {hint && <p className="mt-0.5 text-xs text-[var(--color-muted)]">{hint}</p>}
        </div>
        {to && (
          <Link
            id={linkId}
            to={to}
            aria-labelledby={`${linkId} ${titleId}`}
            className="shrink-0 text-sm font-medium text-[var(--color-brand-blue)] hover:underline"
          >
            {t("superAdmin.dashboard.widgets.viewAll")}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function WidgetSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-8 animate-pulse rounded bg-[var(--color-surface-2)]" />
      ))}
    </div>
  );
}

export function WidgetEmpty() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-1 items-center justify-center py-6 text-sm text-[var(--color-muted)]">
      {t("superAdmin.dashboard.widgets.empty")}
    </div>
  );
}

/** `relative` keeps the button clickable inside a card covered by its link. */
export function WidgetError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="relative z-10 text-sm text-[var(--color-danger-500)]">
      <p>{t("superAdmin.dashboard.error")}</p>
      <button type="button" onClick={onRetry} className="mt-1 cursor-pointer underline">
        {t("common.retry")}
      </button>
    </div>
  );
}
