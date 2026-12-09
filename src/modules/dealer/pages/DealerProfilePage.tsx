/**
 * @file DealerProfilePage.tsx
 *
 * Dealer "الملف الشخصي": the shared provider account page, inside the dealer
 * dashboard, plus the dealer's read-only Miqwad rate.
 */
import { ProviderAccountPage } from "@modules/profile/pages/ProviderAccountPage";
import { DealerCommercialRateCard } from "../components/DealerCommercialRateCard";

export function DealerProfilePage() {
  return <ProviderAccountPage extraSections={<DealerCommercialRateCard />} />;
}
