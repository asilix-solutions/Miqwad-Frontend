/**
 * @file WorkshopAccountPage.tsx
 *
 * The workshop's single profile page (`/provider/workshop/account`, opened
 * from the header avatar menu): the shared provider account page with the
 * workshop-only working-hours section turned on.
 */

import { ProviderAccountPage } from "@modules/profile/pages/ProviderAccountPage";

export function WorkshopAccountPage() {
  return <ProviderAccountPage showWorkingHours />;
}
