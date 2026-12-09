import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { providerServicesApi } from "@shared/provider-services";
import { getDealerDashboardSummary } from "../api/dealerDashboardApi";
import {
  useDealerBalanceQuery,
  useDealerSummaryQuery,
} from "@modules/dealer-finance/hooks/useDealerFinanceQueries";
import { currentMonthRange } from "@modules/dealer-finance/lib/financePeriods";
import { useDealerCommercialRate } from "@modules/dealer-finance/hooks/useDealerCommercialRate";

const DEALER_SCOPE = { kind: "dealer" } as const;

export function useDealerDashboardQuery() {
  const user = useAppSelector((state) => state.auth.user);
  return useQuery({
    queryKey: ["dealer", "dashboard", user?.id],
    queryFn: ({ signal }) => {
      if (!user) throw new Error("Missing authenticated user");
      return getDealerDashboardSummary(user.id, signal);
    },
    enabled: user?.role === "provider",
    retry: false,
  });
}

export function useDealerDashboardData() {
  const user = useAppSelector((state) => state.auth.user);
  const summary = useDealerDashboardQuery();
  const serviceCount =
    summary.data?.user.roleId === 2 ? summary.data.providerMetrics?.totalServices : undefined;
  // Reuse the live catalog only when the summary cannot provide this metric,
  // and never before the backend confirms a Miqwad rate (no rate → no products).
  const { status: rateStatus } = useDealerCommercialRate();
  const products = useQuery({
    queryKey: ["dealer", "dashboard", "products", user?.id],
    queryFn: async () => (await providerServicesApi.list()).total,
    enabled:
      !!user &&
      rateStatus === "set" &&
      serviceCount == null &&
      (summary.isError || summary.isSuccess),
    retry: false,
  });
  // Live Dealer Finance API (replaces the former DEV-only /dealer/dues mock).
  const balance = useDealerBalanceQuery(DEALER_SCOPE, !!user);
  const [monthRange] = useState(currentMonthRange);
  const monthSales = useDealerSummaryQuery(DEALER_SCOPE, monthRange, !!user);
  return { summary, products, balance, monthSales, serviceCount };
}
