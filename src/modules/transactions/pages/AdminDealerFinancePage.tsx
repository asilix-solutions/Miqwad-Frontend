/**
 * Admin view of one dealer's finance (balance, sales, payouts, statement),
 * reached from "الموردين - التجار". Every request carries this `dealerId`.
 */
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowRight, Wallet } from "lucide-react";
import { ErrorState } from "@shared/components/feedback/ErrorState";
import { CommissionSetupAlert } from "@modules/dealer-finance/components/CommissionSetupAlert";
import { CommercialRateCard } from "@modules/dealer-finance/components/CommercialRateCard";
import { FinanceWorkspace } from "@modules/dealer-finance/components/FinanceWorkspace";
import { RecordPayoutButton } from "@modules/dealer-finance/components/RecordPayoutButton";
import { useDealerBalanceQuery } from "@modules/dealer-finance/hooks/useDealerFinanceQueries";
import { useSupplierDetailsQuery } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { dealerDisplayName } from "@modules/dealer-finance/lib/dealerName";

function parseDealerId(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function readDealerName(state: unknown): string | null {
  if (typeof state !== "object" || state === null || !("dealerName" in state)) return null;
  const { dealerName } = state as { dealerName: unknown };
  return typeof dealerName === "string" && dealerName.trim() ? dealerName : null;
}

export function AdminDealerFinancePage() {
  const { t, i18n } = useTranslation();
  const { dealerId: rawDealerId } = useParams();
  const location = useLocation();
  const dealerId = parseDealerId(rawDealerId);
  // Same cache entries as the balance cards and the supplier drawer.
  const balance = useDealerBalanceQuery(
    { kind: "admin", dealerId: dealerId ?? 0 },
    dealerId !== null,
  );
  const supplier = useSupplierDetailsQuery(dealerId);
  // Opened from a supplier row anywhere down the list: start at the top.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [dealerId]);

  if (dealerId === null) {
    return <ErrorState title={t("dealerFinance.admin.invalidDealer")} />;
  }
  const name = dealerDisplayName({ dealerId, dealerName: readDealerName(location.state) }, t);

  return (
    <div dir={i18n.dir()} className="min-w-0 space-y-6">
      <Link
        to="/admin/transactions"
        className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-ink-body)] print:hidden"
      >
        <ArrowRight aria-hidden className="size-4 ltr:rotate-180" />
        {t("dealerFinance.admin.back")}
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Wallet aria-hidden className="mt-1 size-6 shrink-0 text-[var(--color-brand-blue)]" />
          <div>
            <h1 className="text-xl font-bold">
              <bdi>{t("dealerFinance.admin.dealerTitle", { name })}</bdi>
            </h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {t("dealerFinance.admin.dealerSubtitle")}
            </p>
          </div>
        </div>
        <RecordPayoutButton
          dealerId={dealerId}
          dealerName={name}
          balanceDue={balance.data?.balanceDue}
          outstandingBalance={supplier.data?.outstandingBalance}
          balanceFailed={balance.isError}
          className="max-w-xs print:hidden"
        />
      </header>
      <CommissionSetupAlert scope={{ kind: "admin", dealerId }} className="print:hidden" />
      <CommercialRateCard dealerId={dealerId} dealerName={name} className="print:hidden" />
      <FinanceWorkspace
        key={dealerId}
        scope={{ kind: "admin", dealerId }}
        canManage
        accountName={name}
      />
    </div>
  );
}
