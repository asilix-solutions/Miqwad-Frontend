/**
 * @file WorkshopSubscriptionPage.tsx
 *
 * Workshop "الاشتراك" page. The workshop and scrap dashboards read the same
 * backend contract (`/api/ProviderSubscriptions/active`), so both render the
 * shared {@link ProviderSubscriptionView}.
 */

import { ProviderSubscriptionView } from "@modules/subscriptions/components/ProviderSubscriptionView";

export function WorkshopSubscriptionPage() {
  return <ProviderSubscriptionView providerKind="workshop" />;
}
