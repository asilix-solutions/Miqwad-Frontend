/**
 * Warning shown while a dealer has no Miqwad commission percentage
 * (`useDealerCommercialRate` → status "missing"); renders nothing otherwise,
 * including while loading or on error. Used on the dealer's own dashboard and
 * on the admin's page for that dealer; it stays until the rate is assigned
 * and the data is refetched.
 *
 * The admin gets the full box with a link to the dealers list ("الموردين -
 * التجار"); the dealer, who cannot act on it, gets a short notice.
 */
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AlertTriangle, Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@shared/lib/utils";
import { useDealerCommercialRate } from "../hooks/useDealerCommercialRate";
import { useSuppliersSummaryQuery } from "../hooks/useSuppliersQueries";
import { formatFinanceCount } from "../lib/financeFormat";
import type { FinanceScope } from "../types";

/** Suppliers - Dealers, filtered to suppliers without an active rate. */
const WITHOUT_RATE_LIST = "/admin/transactions?rate=notset";

interface CommissionSetupAlertProps {
  scope: FinanceScope;
  className?: string;
}

export function CommissionSetupAlert({ scope, className }: CommissionSetupAlertProps) {
  const { t } = useTranslation();
  const { status } = useDealerCommercialRate(scope);
  if (status !== "missing") return null;
  if (scope.kind === "dealer") return <DealerRateNotice className={className} />;

  return (
    <CommissionAlertBox
      message={t("dealerFinance.commissionSetup.admin.message")}
      productsHidden={t("dealerFinance.commissionSetup.admin.productsHidden")}
      actionLabel={t("dealerFinance.commissionSetup.admin.action")}
      to={WITHOUT_RATE_LIST}
      className={className}
    />
  );
}

/** One short strip, no action: only Miqwad can set the rate. */
function DealerRateNotice({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      className={cn(
        "border-warning-500/30 bg-warning-50 flex items-center gap-3 rounded-[var(--radius-lg)] border px-4 py-3",
        className,
      )}
    >
      <span
        aria-hidden
        className="bg-warning-500/15 text-warning-500 flex size-9 shrink-0 items-center justify-center rounded-full"
      >
        <Percent className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--color-ink-body)]">
          {t("dealerFinance.commissionSetup.dealer.title")}
        </p>
        <p className="text-ink-700 text-xs leading-relaxed">
          {t("dealerFinance.commissionSetup.dealer.message")}
        </p>
      </div>
    </div>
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
