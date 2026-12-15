/**
 * @file useDealerBusinessProfile.ts
 *
 * The signed-in dealer's business record (`GET /api/profile/dealer`).
 * Silent — no toasts here. `data === null` means the account has no dealer
 * record yet (404), which the page shows as an empty state, not an error.
 */

import { useQuery } from "@tanstack/react-query";
import { dealerProfileApi } from "../api/dealerProfileApi";
import { dealerKeys } from "./useDealerQueries";

export const dealerBusinessProfileKey = () => [...dealerKeys.all, "businessProfile"] as const;

export function useDealerBusinessProfile() {
  return useQuery({
    queryKey: dealerBusinessProfileKey(),
    queryFn: () => dealerProfileApi.getBusinessProfile(),
  });
}
