import { useQueries } from "@tanstack/react-query";
import { adminApi } from "../api/adminApi";
import { adminKeys } from "./useAdminQueries";
import type { AuditLogEntry } from "@modules/audit/types";

const ACTOR_STALE_MS = 10 * 60 * 1000;

export interface AuditActors {
  /** Name of who made the change, or the user number when the account can't be read. */
  nameOf: (actorId: string | null) => string;
  emailOf: (actorId: string | null) => string;
  isPending: (actorId: string | null) => boolean;
  isAnyPending: boolean;
}

/**
 * The log only carries user numbers and `/Users` has no filter by several ids,
 * so each distinct user of the page is read once and kept.
 */
export function useAuditActors(entries: AuditLogEntry[]): AuditActors {
  const ids = [...new Set(entries.flatMap((entry) => (entry.actorId ? [entry.actorId] : [])))];
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: adminKeys.user(id),
      queryFn: () => adminApi.getUser(id),
      staleTime: ACTOR_STALE_MS,
      // A deleted account answers 404; its number is shown instead.
      retry: false,
    })),
  });
  const byId = new Map(ids.map((id, index) => [id, results[index]]));

  return {
    nameOf: (actorId) =>
      actorId ? byId.get(actorId)?.data?.fullName?.trim() || `#${actorId}` : "—",
    emailOf: (actorId) => (actorId && byId.get(actorId)?.data?.email?.trim()) || "—",
    isPending: (actorId) => Boolean(actorId && byId.get(actorId)?.isPending),
    isAnyPending: results.some((result) => result.isPending),
  };
}
