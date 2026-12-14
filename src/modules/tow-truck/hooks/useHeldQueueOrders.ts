/**
 * @file useHeldQueueOrders.ts
 * @description Which visible queue orders have an operation of this operator
 * still running or awaiting confirmation (driver change, assignment, cancel).
 * The queue shows those rows as "check the order" instead of offering a new
 * action, so an operator never starts a second mutation on the same order.
 *
 * Read-only: it inspects the same session journals and query cache entries the
 * mutation flows already write; it never creates or clears a lock.
 */
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { driverOperationKey, readDriverJournal } from "../lib/driverOperationGuards";
import { operationLocked, type DriverOperationState } from "../lib/driverOperations";
import { cancellationBlocks } from "../lib/cancellationJournal";

const ASSIGNMENT_HELD_PHASES = new Set(["busy", "uncertain", "accepted"]);

export function useHeldQueueOrders(orderIds: readonly string[]): ReadonlySet<string> {
  const actor = useAppSelector((state) => state.auth.user?.id) ?? "";
  const qc = useQueryClient();
  const subscribe = useCallback((notify: () => void) => qc.getQueryCache().subscribe(notify), [qc]);

  // A joined string keeps the snapshot referentially stable between renders.
  const heldIds = useSyncExternalStore(
    subscribe,
    () => {
      if (!actor || orderIds.length === 0) return "";
      const driverState =
        qc.getQueryData<DriverOperationState>(driverOperationKey(actor)) ??
        readDriverJournal(actor);
      const driverLockedOrderId = operationLocked(driverState)
        ? driverState.operation?.orderId
        : undefined;
      return orderIds
        .filter((orderId) => {
          if (driverLockedOrderId === orderId) return true;
          if (cancellationBlocks(qc, actor, orderId)) return true;
          const assignState = qc.getQueryData<{ phase: string }>([
            "tow-truck-assignment-outcome",
            actor,
            orderId,
          ]);
          if (assignState && ASSIGNMENT_HELD_PHASES.has(assignState.phase)) return true;
          try {
            return sessionStorage.getItem(`miqwad:initial-assignment:${actor}:${orderId}`) !== null;
          } catch {
            // Without session storage the outcome cannot be ruled out: stay safe.
            return true;
          }
        })
        .join(",");
    },
    () => "",
  );

  return useMemo(() => new Set(heldIds ? heldIds.split(",") : []), [heldIds]);
}
