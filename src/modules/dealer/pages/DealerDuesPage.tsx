/**
 * @file DealerDuesPage.tsx
 *
 * Dealer financial dues (المستحقات المالية) — wired to the backend Dealer
 * Finance & Payouts API (`/financial-accounts/me/*`, `/payouts`). Replaces the
 * former DEV-only `/dealer/dues` mock bridge, which does not exist on the real
 * backend. The dealer scope never sends `dealerId` (the API uses the token).
 */

import { useTranslation } from "react-i18next";
import { Wallet } from "lucide-react";
import { useAppSelector } from "@app/store";
import { ProviderPageHeader } from "@shared/provider-ui";
import { FinanceWorkspace } from "@modules/dealer-finance/components/FinanceWorkspace";

const DEALER_SCOPE = { kind: "dealer" } as const;

export function DealerDuesPage() {
  const { t } = useTranslation();
  const accountName = useAppSelector((state) => state.auth.user?.fullName?.trim() || undefined);
  return (
    <div className="space-y-8">
      <div className="provider-fade-up print:hidden">
        <ProviderPageHeader
          icon={<Wallet className="h-5 w-5" aria-hidden />}
          title={t("dealer.dues.title")}
          subtitle={t("dealer.dues.subtitle")}
        />
      </div>
      <FinanceWorkspace scope={DEALER_SCOPE} canManage={false} accountName={accountName} />
    </div>
  );
}
