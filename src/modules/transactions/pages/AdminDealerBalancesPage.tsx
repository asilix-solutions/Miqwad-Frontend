/**
 * Admin "الموردين - التجار" (Suppliers - Dealers; dealer balances), one sidebar entry with two views:
 * - `due` (default): balances calculated by the backend Dealer Finance API
 *   (`GET /financial-accounts`) — who Miqwad owes, with payout actions.
 * - `manual`: the existing manual balance records (`/transaction`), unchanged.
 */
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { ProviderTabs } from "@shared/provider-ui";
import { DealersToPayPanel } from "@modules/dealer-finance/components/DealersToPayPanel";
import { AdminTransactionsPage } from "./AdminTransactionsPage";

const VIEWS = ["due", "manual"] as const;
type BalancesView = (typeof VIEWS)[number];

export function AdminDealerBalancesPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const view: BalancesView = searchParams.get("view") === "manual" ? "manual" : "due";

  return (
    <div dir={i18n.dir()} className="min-w-0 space-y-5">
      <nav aria-label={t("dealerFinance.admin.tabsLabel")}>
        <ProviderTabs
          tabs={VIEWS.map((value) => ({
            value,
            label: t(
              value === "due" ? "dealerFinance.admin.dueTab" : "dealerFinance.admin.manualTab",
            ),
          }))}
          value={view}
          onChange={(next) => {
            const params = new URLSearchParams(searchParams);
            if (next === "due") params.delete("view");
            else params.set("view", next);
            setSearchParams(params, { replace: true });
          }}
        />
      </nav>
      {view === "due" ? <DealersToPayPanel /> : <AdminTransactionsPage />}
    </div>
  );
}
