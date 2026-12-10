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
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@shared/lib/utils";
import { useDealerCommercialRate } from "../hooks/useDealerCommercialRate";
import type { FinanceScope } from "../types";

type CommissionSetupAudience = FinanceScope["kind"];

const ACTION_TARGET: Record<CommissionSetupAudience, string> = {
  admin: "/admin/transactions",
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

  const audience = scope.kind;
  const keyBase = `dealerFinance.commissionSetup.${audience}`;

  return (
    <section
      role="alert"
      aria-labelledby="commission-setup-title"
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
            id="commission-setup-title"
            className="font-display text-base font-semibold text-[var(--color-ink-body)]"
          >
            {t("dealerFinance.commissionSetup.title")}
          </h2>
          <p className="text-ink-700 text-sm leading-relaxed">{t(`${keyBase}.message`)}</p>
          <p className="text-ink-700 text-sm leading-relaxed font-medium">
            {t(`${keyBase}.productsHidden`)}
          </p>
        </div>
      </div>
      <Button asChild variant="outline" className="shrink-0 self-start bg-white">
        <Link to={ACTION_TARGET[audience]}>{t(`${keyBase}.action`)}</Link>
      </Button>
    </section>
  );
}
