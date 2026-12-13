import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { ProviderTabs } from "@shared/provider-ui";
import type { FinanceFilters, FinanceScope } from "../types";
import { currentMonthRange, isDateRangeValid } from "../lib/financePeriods";
import { FinanceBalanceCards } from "./FinanceBalanceCards";
import { FinanceFiltersBar } from "./FinanceFiltersBar";
import { FinanceOverview } from "./FinanceOverview";
import { FinanceSales } from "./FinanceSales";
import { FinancePayouts } from "./FinancePayouts";
import { FinanceStatement } from "./FinanceStatement";
import { FinanceTransactions } from "./FinanceTransactions";

const TABS = ["overview", "sales", "payouts", "transactions", "statement"] as const;
type FinanceTab = (typeof TABS)[number];

function isFinanceTab(value: string | null): value is FinanceTab {
  return value !== null && (TABS as readonly string[]).includes(value);
}

/**
 * The dealer-finance workspace shared by the Dealer page and the Admin dealer
 * view. One period filter drives overview, sales, payouts and transactions so every number
 * on screen describes the same period; the statement uses its own month.
 */
export function FinanceWorkspace({
  scope,
  canManage,
  accountName,
}: {
  scope: FinanceScope;
  canManage: boolean;
  /** Dealer / company name printed on exported PDFs. */
  accountName?: string;
}) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const tab: FinanceTab = isFinanceTab(requestedTab) ? requestedTab : "overview";
  const [filters, setFilters] = useState<FinanceFilters>(() => currentMonthRange());
  const filtersValid = isDateRangeValid(filters.from, filters.to);

  const selectTab = (next: string) => {
    const params = new URLSearchParams(searchParams);
    if (next === "overview") params.delete("tab");
    else params.set("tab", next);
    setSearchParams(params, { replace: true });
  };

  return (
    <div className="space-y-6">
      <FinanceBalanceCards scope={scope} />

      <ProviderTabs
        tabs={TABS.map((value) => ({ value, label: t(`dealerFinance.tabs.${value}`) }))}
        value={tab}
        onChange={selectTab}
        className="print:hidden"
      />

      {tab !== "statement" && (
        <div className="print:hidden">
          <FinanceFiltersBar
            value={filters}
            onChange={setFilters}
            onReset={() => setFilters(currentMonthRange())}
            showStatus={tab === "overview" || tab === "sales"}
          />
        </div>
      )}

      {tab === "overview" && (
        <FinanceOverview scope={scope} filters={filters} enabled={filtersValid} />
      )}
      {tab === "sales" && (
        <FinanceSales
          scope={scope}
          filters={filters}
          enabled={filtersValid}
          accountName={accountName}
        />
      )}
      {tab === "payouts" && (
        <FinancePayouts
          scope={scope}
          filters={filters}
          enabled={filtersValid}
          canManage={canManage}
        />
      )}
      {tab === "transactions" && (
        <FinanceTransactions
          scope={scope}
          filters={filters}
          enabled={filtersValid}
          canManage={canManage}
          accountName={accountName}
        />
      )}
      {tab === "statement" && <FinanceStatement scope={scope} />}
    </div>
  );
}
