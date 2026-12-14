import { z } from "zod";
import { serviceSnapshot, type RemovalReceipt } from "./reassignment";
import { getRolePermissions, hasPermission } from "@shared/auth/permissions";
import { AppError } from "@shared/types/api";
import type { AdminUserRow } from "@modules/admin/types";
import type { TowTruckOrder } from "./towTruckModel";
import { keyedMessage, REMOVAL_KEY_MESSAGES } from "./assignmentFeedback";

export type DriverAction = "remove" | "activate" | "deactivate";
export interface OperationIdentity {
  kind: DriverAction;
  orderId: string;
  driverId: string;
  acknowledged?: boolean;
  removal?: RemovalReceipt;
}
export interface DriverProposal extends OperationIdentity {
  snapshot: string;
  driverName: string;
  orderNumber: string;
  note?: string;
  riskConfirmed?: boolean;
}
export interface DriverOperationState {
  phase:
    | "idle"
    | "busy"
    | "rejected"
    | "uncertain"
    | "accepted"
    | "retryable"
    | "success"
    | "observed";
  message?: string;
  operation?: OperationIdentity;
  financeBefore?: string;
  financialWarning?: boolean;
  refreshFailed?: boolean;
}
export function driverOperationAuthorized(
  actor: string,
  user: { id: string; role?: string; permissions?: string[] } | null | undefined,
  kind: DriverAction,
): boolean {
  const permissions = user?.permissions?.length ? user.permissions : getRolePermissions(user?.role);
  return (
    !!actor &&
    user?.id === actor &&
    hasPermission(permissions, "orders.view") &&
    (kind === "remove"
      ? hasPermission(permissions, "orders.manage")
      : hasPermission(permissions, "users.view") &&
        hasPermission(permissions, kind === "activate" ? "users.restore" : "users.suspend"))
  );
}
export const noteSchema = z.object({
  note: z.string().trim().min(1, "opsReasonRequired").max(500, "opsReasonLong"),
});
export const validDriverId = (id: string) =>
  /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
export function verifiedDriver(user: AdminUserRow, id: string): boolean {
  return (
    validDriverId(id) && user.id === id && user.role === 5 && typeof user.isActive === "boolean"
  );
}
export function driverSnapshot(user: AdminUserRow): string {
  return JSON.stringify([user.id, user.role, user.isActive, user.fullName]);
}
export function operationLocked(state: DriverOperationState): boolean {
  return ["busy", "uncertain", "accepted"].includes(state.phase);
}
export function operationRejection(error: unknown): string | null {
  if (!(error instanceof AppError)) return null;
  if (error.code === "OP_REJECTED" && error.status === undefined) return "opsRejected";
  if (error.status && error.status >= 400 && error.status < 500) {
    const keyed = keyedMessage(error, REMOVAL_KEY_MESSAGES);
    if (keyed) return keyed;
  }
  switch (error.status) {
    case 400:
    case 422:
      return "opsValidation";
    case 401:
      return "opsAuthentication";
    case 403:
      return "opsForbidden";
    case 404:
      return "opsMissing";
    case 409:
      return "opsConflict";
    default:
      return null;
  }
}
export interface OperationDependencies {
  get: () => DriverOperationState;
  set: (state: DriverOperationState) => void;
  authorized: (kind: DriverAction) => boolean;
  conflict: (operation: Pick<OperationIdentity, "kind" | "orderId">) => boolean;
  readOrder: (id: string) => Promise<TowTruckOrder>;
  readDriver: (id: string) => Promise<AdminUserRow>;
  send: (operation: OperationIdentity, note?: string) => Promise<void>;
  mark: (operation: OperationIdentity) => void;
  clear: () => void;
  verifiedRemoval?: (receipt: RemovalReceipt) => void;
  invalidate: (operation: OperationIdentity) => Promise<void>;
}
const consumed = new WeakSet<DriverProposal>();

async function reconcile(d: OperationDependencies, state: DriverOperationState): Promise<void> {
  const operation = state.operation;
  if (!operation) {
    d.set({ phase: "uncertain", message: "opsRecoveryMissing" });
    return;
  }
  const accepted = !!operation.acknowledged;
  if (!d.authorized(operation.kind)) {
    d.set({ ...state, phase: accepted ? "accepted" : "uncertain", message: "opsForbidden" });
    return;
  }
  try {
    let complete: boolean,
      changed = false,
      financialWarning = false,
      statusNotWaiting = false;
    if (operation.kind === "remove") {
      const order = await d.readOrder(operation.orderId);
      if (order.id !== operation.orderId || order.assignment === "unknown")
        throw new Error("Unverified order");
      // The driver being gone is the outcome of DELETE. The backend may keep a
      // paid/accepted order in Ready/Shipped after removal; that must not trap
      // the order as "awaiting read" forever. No result box is shown then: the
      // dispatch section already explains why a new driver cannot be assigned.
      complete = order.assignment === "unassigned";
      statusNotWaiting = complete && order.statusCode !== 1;
      changed = order.assignment === "assigned" && order.driverId !== operation.driverId;
      financialWarning =
        !operation.removal ||
        operation.removal.finance !== order.financeSnapshot ||
        operation.removal.service !== serviceSnapshot(order);
      if (!accepted) {
        d.set({ ...state, financialWarning, phase: "uncertain", message: "r2UncertainFinality" });
        return;
      }
      if (complete && financialWarning) {
        // Removal is done; payment data changed on the server. Show it without
        // locking the order: the backend owns payment state.
        d.clear();
        d.set({ ...state, financialWarning, phase: "observed", message: "r2FinancialChanged" });
        return;
      }
      if (complete && !financialWarning && operation.removal)
        d.verifiedRemoval?.(operation.removal);
    } else {
      const user = await d.readDriver(operation.driverId);
      if (!verifiedDriver(user, operation.driverId)) throw new Error("Unverified account");
      complete = user.isActive === (operation.kind === "activate");
    }
    if (complete || changed || !accepted) {
      // If durable cleanup fails, leave recovery locked rather than losing the journal.
      d.clear();
      d.set({
        ...state,
        financialWarning,
        phase: complete ? (accepted ? "success" : "observed") : changed ? "observed" : "retryable",
        message: complete
          ? accepted
            ? statusNotWaiting
              ? undefined
              : `opsSuccess_${operation.kind}`
            : "opsObserved"
          : changed
            ? "opsDifferentDriver"
            : "opsRetryReview",
      });
    } else {
      d.set({ ...state, financialWarning, phase: "accepted", message: "opsAwaitingRead" });
    }
  } catch {
    d.set({
      ...state,
      phase: accepted ? "accepted" : "uncertain",
      message: accepted ? "opsRefreshFailed" : "opsUncertain",
    });
  }
}

export async function submitDriverOperation(
  d: OperationDependencies,
  proposal: DriverProposal,
): Promise<void> {
  if (consumed.has(proposal) || operationLocked(d.get())) return;
  if (d.conflict(proposal)) {
    d.set({ phase: "rejected", message: "opsMutationConflict" });
    return;
  }
  if (!d.authorized(proposal.kind)) {
    d.set({ phase: "rejected", message: "opsForbidden" });
    return;
  }
  if (!validDriverId(proposal.orderId) || !validDriverId(proposal.driverId)) {
    d.set({ phase: "rejected", message: "opsIdentity" });
    return;
  }
  const note =
    proposal.kind === "deactivate" ? noteSchema.safeParse({ note: proposal.note }) : null;
  if (note && !note.success) {
    d.set({ phase: "rejected", message: "opsReasonInvalid" });
    return;
  }
  d.set({ phase: "busy", message: "opsChecking" });
  let financeBefore: string | undefined;
  let removal: RemovalReceipt | undefined;
  try {
    if (proposal.kind === "remove") {
      const order = await d.readOrder(proposal.orderId);
      if (
        order.id !== proposal.orderId ||
        order.assignment !== "assigned" ||
        order.driverId !== proposal.driverId ||
        order.operationSnapshot !== proposal.snapshot
      ) {
        d.set({ phase: "rejected", message: "opsChanged" });
        return;
      }
      if (order.removalPayment !== "pending" && !proposal.riskConfirmed) {
        d.set({ phase: "rejected", message: "opsRiskRequired" });
        return;
      }
      financeBefore = order.financeSnapshot;
      removal = {
        orderId: order.id,
        driverId: proposal.driverId,
        finance: order.financeSnapshot,
        service: serviceSnapshot(order),
      };
    } else {
      const user = await d.readDriver(proposal.driverId);
      if (
        !verifiedDriver(user, proposal.driverId) ||
        driverSnapshot(user) !== proposal.snapshot ||
        user.isActive === (proposal.kind === "activate")
      ) {
        d.set({ phase: "rejected", message: "opsAccountChanged" });
        return;
      }
    }
    if (!d.authorized(proposal.kind)) {
      d.set({ phase: "rejected", message: "opsForbidden" });
      return;
    }
    if (d.conflict(proposal)) {
      d.set({ phase: "rejected", message: "opsMutationConflict" });
      return;
    }
  } catch (error) {
    d.set({ phase: "rejected", message: operationRejection(error) ?? "opsPreflightFailed" });
    return;
  }
  const operation: OperationIdentity = {
    kind: proposal.kind,
    orderId: proposal.orderId,
    driverId: proposal.driverId,
    ...(removal ? { removal } : {}),
  };
  consumed.add(proposal);
  try {
    d.mark(operation);
  } catch {
    d.set({ phase: "rejected", message: "opsStorage" });
    return;
  }
  d.set({ phase: "busy", message: "opsSending", operation, financeBefore });
  try {
    await d.send(operation, note?.success ? note.data.note : undefined);
    operation.acknowledged = true;
    try {
      d.mark(operation);
    } catch {
      /* The pending marker remains; reload uses conservative GET recovery. */
    }
  } catch (error) {
    const rejection = operationRejection(error);
    if (rejection) {
      try {
        d.clear();
      } catch {
        d.set({ phase: "uncertain", message: "opsStorage", operation, financeBefore });
        return;
      }
      // A rejected action may reflect another administrator's change. Refresh
      // the affected record while retaining the explicit rejection outcome.
      let refreshFailed = false;
      if (
        d.authorized(operation.kind) &&
        !["opsAuthentication", "opsForbidden"].includes(rejection)
      ) {
        await d.invalidate(operation).catch(() => undefined);
        try {
          if (operation.kind === "remove") await d.readOrder(operation.orderId);
          else await d.readDriver(operation.driverId);
        } catch {
          refreshFailed = true;
        }
      }
      d.set({ phase: "rejected", message: rejection, operation, refreshFailed });
      return;
    }
  }
  const state: DriverOperationState = {
    phase: "busy",
    message: "opsChecking",
    operation,
    financeBefore,
  };
  d.set(state);
  await d.invalidate(operation).catch(() => undefined);
  await reconcile(d, state);
}

// Clears a stale per-tab journal after the admin checked the order. It never
// sends anything; the next action still re-reads the order from the server.
export function dismissDriverOperationLock(d: OperationDependencies): void {
  if (d.get().phase === "busy") return;
  try {
    d.clear();
  } catch {
    /* ignore storage errors when clearing */
  }
  d.set({ phase: "idle" });
}

export async function recoverDriverOperation(d: OperationDependencies): Promise<void> {
  const state = d.get();
  if (state.phase === "busy") return;
  const operation = state.operation;
  if (!operation || !validDriverId(operation.orderId) || !validDriverId(operation.driverId)) {
    d.set({ ...state, phase: "uncertain", message: "opsRecoveryMissing" });
    return;
  }
  if (!d.authorized(operation.kind)) {
    d.set({ ...state, message: "opsForbidden" });
    return;
  }
  // Recovery only reads the recorded operation. Mutation conflicts must not
  // prevent an authorized GET or substitute the currently displayed order.

  d.set({ ...state, phase: "busy", message: "opsChecking" });
  await d.invalidate(operation).catch(() => undefined);
  await reconcile(d, state);
}
