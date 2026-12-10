/**
 * Warning shown while a dealer has no Miqwad commission percentage
 * (`useDealerCommercialRate` → status "missing"); renders nothing otherwise,
 * including while loading or on error. Used on the dealer's own dashboard and
 * on the admin's page for that dealer; it stays until the rate is assigned
 * and the data is refetched.
 *
 * The dealer cannot open admin pages, so the action differs per audience:
 * the admin goes to the dealers list ("الموردين - التجار"), the dealer to
 * their profile, where the rate card shows the current state.
 */
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@shared/lib/utils";
import { useDealerCommercialRate } from "../hooks/useDealerCommercialRate";
import { useSuppliersSummaryQuery } from "../hooks/useSuppliersQueries";
import { formatFinanceCount } from "../lib/financeFormat";
import type { FinanceScope } from "../types";

type CommissionSetupAudience = FinanceScope["kind"];

/** Suppliers - Dealers, filtered to suppliers without an active rate. */
const WITHOUT_RATE_LIST = "/admin/transactions?rate=notset";

const ACTION_TARGET: Record<CommissionSetupAudience, string> = {
  admin: WITHOUT_RATE_LIST,
  dealer: "/provider/dealer/profile",
};

interface CommissionSetupAlertProps {
  scope: FinanceScope;
  className?: string;
}

export function CommissionSetupAlert({ scope, className }: CommissionSetupAlertProps) {
  const { t } = useTranslation();
  const { status } = useDealerCommercialRate(scope);
  if (status !== "missing") return null;

  const keyBase = `dealerFinance.commissionSetup.${scope.kind}`;
  return (
    <CommissionAlertBox
      message={t(`${keyBase}.message`)}
      productsHidden={t(`${keyBase}.productsHidden`)}
      actionLabel={t(`${keyBase}.action`)}
      to={ACTION_TARGET[scope.kind]}
      className={className}
    />
  );
}

/**
 * Admin-wide version (admin dashboard): shown while
 * `GET /suppliers/summary` → `suppliersWithoutCommercialRate` > 0. The action
 * opens Suppliers - Dealers already filtered to suppliers without a rate.
 * Renders nothing while loading, on error, or when the count is 0 / not sent.
 */
export function SuppliersWithoutRateAlert({ className }: { className?: string }) {
  const { t, i18n } = useTranslation();
  const summary = useSuppliersSummaryQuery();
  const count = summary.data?.suppliersWithoutCommercialRate ?? 0;
  if (count <= 0) return null;

  return (
    <CommissionAlertBox
      message={t("dealerFinance.commissionSetup.admin.message")}
      productsHidden={t("dealerFinance.commissionSetup.admin.productsHidden")}
      count={t("dealerFinance.commissionSetup.admin.count", {
        count,
        formatted: formatFinanceCount(count, i18n.language),
      })}
      actionLabel={t("dealerFinance.commissionSetup.admin.action")}
      to={WITHOUT_RATE_LIST}
      className={className}
    />
  );
}

function CommissionAlertBox({
  message,
  productsHidden,
  count,
  actionLabel,
  to,
  className,
}: {
  message: string;
  productsHidden: string;
  count?: string;
  actionLabel: string;
  to: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section
      role="alert"
      aria-labelledby={titleId}
      className={cn(
        "border-warning-500/30 border-s-warning-500 bg-warning-50 flex flex-col gap-4 rounded-[var(--radius-md)] border border-s-4 p-4 sm:flex-row sm:items-start sm:p-5",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          aria-hidden
          className="bg-warning-500/15 text-warning-500 flex size-9 shrink-0 items-center justify-center rounded-full"
        >
          <AlertTriangle className="size-5" />
        </span>
        <div className="min-w-0 space-y-1.5">
          <h2
            id={titleId}
            className="font-display text-base font-semibold text-[var(--color-ink-body)]"
          >
            {t("dealerFinance.commissionSetup.title")}
          </h2>
          {count && (
            <p className="text-warning-500 text-sm font-bold tabular-nums">
              <bdi>{count}</bdi>
            </p>
          )}
          <p className="text-ink-700 text-sm leading-relaxed">{message}</p>
          <p className="text-ink-700 text-sm leading-relaxed font-medium">{productsHidden}</p>
        </div>
      </div>
      <Button asChild variant="outline" className="h-11 shrink-0 self-start bg-white">
        <Link to={to}>{actionLabel}</Link>
      </Button>
    </section>
  );
}
