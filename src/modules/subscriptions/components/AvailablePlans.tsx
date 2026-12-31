/**
 * @file AvailablePlans.tsx
 * @description The plans a workshop or scrap account can be on, with the amount
 * paid. Informational: `POST /ProviderSubscriptions/checkout` refuses both roles
 * (400, company name + VAT number missing) and no endpoint lets them fill those
 * in, so a pay button would take money for a subscription that is never opened.
 */
import { useTranslation } from "react-i18next";
import { Info } from "lucide-react";
import { ProviderCard } from "@shared/provider-ui";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import { useSubscriptionPlans } from "../hooks/useSubscriptionQueries";
import { offeredPlans } from "../lib/subscriptionPlans";

export function AvailablePlans({ providerKind }: { providerKind: "workshop" | "scrap" }) {
  const { t } = useTranslation();
  const plans = offeredPlans(useSubscriptionPlans().data?.items ?? []);
  if (plans.length === 0) return null;

  return (
    <section aria-labelledby="provider-available-plans" className="space-y-3">
      <h3
        id="provider-available-plans"
        className="text-sm font-semibold text-[var(--color-ink-body)]"
      >
        {t("providerSubscription.plans.title")}
      </h3>
      <p
        role="note"
        className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-sm text-[var(--color-muted)]"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {t(`providerSubscription.plans.${providerKind}Note`)}
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => (
          <ProviderCard key={plan.id} as="li" className="flex flex-col gap-3">
            <div className="space-y-1">
              <h4 className="font-semibold break-words text-[var(--color-ink-body)]">
                {plan.name}
              </h4>
              <p className="text-xs text-[var(--color-muted)]">
                {t("providerSubscription.durationDays", { days: plan.durationInDays })}
              </p>
            </div>
            {plan.description && (
              <p className="text-sm text-[var(--color-muted)]">{plan.description}</p>
            )}
            <div className="mt-auto border-t border-[var(--color-divider)] pt-3">
              <FinanceMoney value={plan.totalPrice} className="text-lg font-bold" />
              <p className="text-xs text-[var(--color-muted)]">
                {t("providerSubscription.plans.withTax")}
              </p>
            </div>
          </ProviderCard>
        ))}
      </ul>
    </section>
  );
}
