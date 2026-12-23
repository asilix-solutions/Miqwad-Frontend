/**
 * @file useSaveDealerBusinessProfile.ts
 *
 * Saves the dealer's business record. Silent — no toasts here.
 *
 * An edit re-reads the record right before the PUT: the endpoint replaces
 * everything, so sending the page's cached copy could undo a change made
 * elsewhere (e.g. a new IBAN saved from another device).
 */

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AppError } from "@shared/types/api";
import { dealerProfileApi } from "../api/dealerProfileApi";
import {
  applyBusinessChanges,
  BUSINESS_PROFILE_NOT_SENT,
  type BusinessChanges,
} from "../lib/businessProfileEdit";
import { dealerBusinessProfileKey } from "./useDealerBusinessProfile";

export function useSaveDealerBusinessProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (changes: BusinessChanges): Promise<void> => {
      const latest = await dealerProfileApi.getBusinessProfile().catch(() => {
        throw new AppError("Business profile could not be re-read", BUSINESS_PROFILE_NOT_SENT);
      });
      const body = applyBusinessChanges(latest, changes);
      if (latest) await dealerProfileApi.updateBusinessProfile(body);
      else await dealerProfileApi.createBusinessProfile(body);
    },
    // Also after a failure: an unanswered PUT may still have been applied.
    onSettled: () => qc.invalidateQueries({ queryKey: dealerBusinessProfileKey() }),
  });
}
