/**
 * @file cancellationModel.ts
 * @description Domain logic, eligibility guards, and error reconciliation for
 * Admin Tow Truck Order cancellation.
 * Backend rules (System Update 2026-12-02): an unpaid order (InWaiting/Ready)
 * is cancelled with no body; a PAID order (InWaiting/Ready/Shipped) is admin-only
 * and needs `cancellationFee` (SAR, 0..total) — the customer gets
 * `total - fee` back through Tap. A Received order cannot be cancelled. If the
 * Tap refund fails the order stays Canceled + Paid (409) and the admin calls
 * cancel again; the server reuses the fee saved the first time.
 * Prevents duplicate mutations, shows the server's localised 400/409 message,
 * and reconciles uncertain network outcomes by GET.
 */
import { AppError } from "@shared/types/api";
import type { RawOrder } from "@modules/orders/api/ordersApi";
import type { TowTruckOrder } from "./towTruckModel";

export type CancellationEligibility =
  | {
      eligible: true;
      /** Paid order: the admin must enter a cancellation fee. */
      paid: boolean;
      /** Canceled + still Paid: a previous Tap refund failed; cancel again to retry it. */
      refundRetry: boolean;
    }
  | { eligible: false; reason: "alreadyCancelled" | "received" | "unknownPayment" };

const isPaid = (order: TowTruckOrder) => order.paymentCode === 2 || order.paymentStatus === "Paid";
const isCancelled = (order: TowTruckOrder) => order.statusCode === 5 || order.status === "Canceled";

/**
 * Who may be cancelled (the backend stays the final authority and answers 409):
 * - Received (4): never.
 * - Canceled (5) and refunded/unpaid: already done.
 * - Canceled (5) but still Paid: the refund failed — cancel again to retry it.
 * - Paid: allowed with a fee. Unpaid: allowed without one.
 * - Corrupted / invalid payment status: reported as unverified uncertainty.
 */
export function orderCancellationEligibility(
  order: TowTruckOrder | null | undefined,
): CancellationEligibility {
  if (!order) {
    return { eligible: false, reason: "unknownPayment" };
  }
  if (isCancelled(order)) {
    return isPaid(order)
      ? { eligible: true, paid: true, refundRetry: true }
      : { eligible: false, reason: "alreadyCancelled" };
  }
  if (order.statusCode === 4 || order.status === "Received") {
    return { eligible: false, reason: "received" };
  }
  if (
    !order.paymentStatusValid ||
    (order.paymentCode !== null &&
      order.paymentCode !== undefined &&
      ![0, 1, 2, 3, 4].includes(order.paymentCode))
  ) {
    return { eligible: false, reason: "unknownPayment" };
  }
  return { eligible: true, paid: isPaid(order), refundRetry: false };
}

/** Unblocked reason key (under `towTruck.`) for a non-eligible order. */
export function cancellationBlockedKey(order: TowTruckOrder | null | undefined): string {
  const eligibility = orderCancellationEligibility(order);
  if (eligibility.eligible) return "cancelForbidden";
  return eligibility.reason === "alreadyCancelled"
    ? "cancelBlockedAlreadyCancelled"
    : eligibility.reason === "received"
      ? "cancelBlockedReceived"
      : "cancelBlockedUnknownPayment";
}

/**
 * The fee a paid cancellation may send: SAR, at most 2 decimals, 0..total.
 * `null` = not a valid fee. Without a known total only the lower bound is
 * checked here; the server validates the rest (400).
 */
export function parseCancellationFee(input: string, total: number | null): number | null {
  const text = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const fee = Number(text);
  if (!Number.isFinite(fee) || fee < 0) return null;
  if (total !== null && fee > total) return null;
  return fee;
}

/**
 * Whether the order's status has an active fee rule (cancellation-fee-rules):
 * "active" / "none" when the rules were read, "unknown" when they could not be
 * (or do not apply, e.g. a refund retry). Only a known "none" needs a typed fee.
 */
export type FeeRuleAvailability = "active" | "none" | "unknown";

export type CancellationFeeChoice =
  | { valid: true; fee: number | null }
  | { valid: false; reason: "cancelFeeRange" | "cancelFeeRequired" };

/**
 * The fee field is optional for a paid order: empty sends no `cancellationFee`
 * and the backend applies the status rule. Empty is refused only when the
 * rules were read and the status has no active one (the backend would 400).
 */
export function resolveCancellationFee(
  input: string,
  total: number | null,
  rule: FeeRuleAvailability,
): CancellationFeeChoice {
  if (!input.trim()) {
    return rule === "none"
      ? { valid: false, reason: "cancelFeeRequired" }
      : { valid: true, fee: null };
  }
  const fee = parseCancellationFee(input, total);
  return fee === null ? { valid: false, reason: "cancelFeeRange" } : { valid: true, fee };
}

export type CancellationPhase =
  | "idle"
  | "preflight"
  | "busy"
  | "checking"
  | "conflict"
  | "rejected"
  | "accepted"
  | "uncertain"
  | "readFailed"
  | "success";

export interface CancellationState {
  phase: CancellationPhase;
  message?: string;
  /** The backend's localised text for a 400/409 (shown as is). */
  serverMessage?: string;
  acknowledged?: boolean;
  isConflict?: boolean;
  isUncertain?: boolean;
  isPrivacy404?: boolean;
}

export interface CancellationRejectionInfo {
  key: string;
  serverMessage?: string;
  status?: number;
  isConflict?: boolean;
  isPrivacy404?: boolean;
  isUncertain?: boolean;
}

/** axios's own English text when the response had no envelope — never shown. */
const TRANSPORT_MESSAGE =
  /^(Request failed with status code \d+|Network Error|timeout of \d+ms exceeded)$/;

function serverText(error: AppError): string | undefined {
  const text = error.message?.trim();
  return text && !TRANSPORT_MESSAGE.test(text) ? text : undefined;
}

export function cancellationRejection(error: unknown): CancellationRejectionInfo {
  if (error instanceof AppError) {
    if (error.code === "OP_REJECTED" && error.status === undefined)
      return { key: "cancelValidation", serverMessage: serverText(error) };
    // 409: paid order by a non-admin, Received order, or the Tap refund failed.
    if (error.status === 409)
      return {
        key: "cancelConflict",
        status: 409,
        isConflict: true,
        serverMessage: serverText(error),
      };
    if (error.status === 404) return { key: "cancelNotFound", status: 404, isPrivacy404: true };
    if (error.status === 401 || error.status === 403)
      return { key: "cancelForbidden", status: error.status };
    if (error.status === 400 || error.status === 422)
      return { key: "cancelValidation", status: error.status, serverMessage: serverText(error) };
  }
  return { key: "cancelUncertain", isUncertain: true };
}

export interface CancellationDependencies {
  actor: string;
  orderId: string;
  authorized: () => boolean;
  conflict: () => boolean;
  get: () => CancellationState;
  set: (state: CancellationState) => void;
  readOrder: (id: string) => Promise<TowTruckOrder>;
  sendCancel: (id: string, payload?: { cancellationFee: number }) => Promise<RawOrder | null>;
  mark: (outcome: "pending" | "acknowledged" | "observed") => void;
  clear: () => void;
  invalidate: () => Promise<void>;
}

const inFlight = new Set<string>();
const flightKey = (d: CancellationDependencies) => JSON.stringify([d.actor, d.orderId]);

export function cancellationBusy(state: CancellationState): boolean {
  return ["preflight", "busy", "checking"].includes(state.phase);
}

export function operationCancellationLocked(state: CancellationState): boolean {
  return (
    cancellationBusy(state) ||
    ["accepted", "uncertain", "readFailed", "success"].includes(state.phase)
  );
}

// Closing the dialog is presentation only. A completed observation is also retained
// so an old cached order cannot authorize a second cancellation.
export function resetCancellationReview(state: CancellationState): CancellationState {
  return operationCancellationLocked(state) ? state : { phase: "idle" };
}

function eligibilityMessage(order: TowTruckOrder): string | null {
  const eligibility = orderCancellationEligibility(order);
  if (!eligibility.eligible) return cancellationBlockedKey(order);
  if (!order.status || order.statusCode === null || ![1, 2, 3, 4, 5].includes(order.statusCode))
    return "cancelReviewFailed";
  return null;
}

async function observe(d: CancellationDependencies, acknowledged = false): Promise<void> {
  try {
    if (!d.authorized()) throw new Error("Permission changed");
    const order = await d.readOrder(d.orderId);
    if (!d.authorized() || order.id !== d.orderId) throw new Error("Unverified order");
    // Canceled but still Paid = the refund has not gone through (or a failed
    // refund is being retried): not done yet, so never shown as success.
    if (order.statusCode === 5 && order.status === "Canceled" && !isPaid(order)) {
      // Persist a safe tombstone rather than releasing the lock against stale caches.
      d.mark("observed");
      d.set({ phase: "success", message: "cancelSuccess", acknowledged });
    } else {
      d.set({
        phase: acknowledged ? "accepted" : "uncertain",
        message: acknowledged ? "cancelAcknowledged" : "cancelUncertain",
        acknowledged,
        isUncertain: true,
      });
    }
  } catch {
    d.set({ phase: "readFailed", message: "cancelReadFailed", acknowledged, isUncertain: true });
  }
}

/**
 * `feeInput` is the admin's text for a paid order (ignored for an unpaid one);
 * empty lets the status fee rule apply. `feeRule` says whether that rule exists.
 */
export async function submitOrderCancellation(
  d: CancellationDependencies,
  order: TowTruckOrder,
  feeInput = "",
  feeRule: FeeRuleAvailability = "unknown",
): Promise<void> {
  const key = flightKey(d);
  // Only a new review can authorize a write; rejection requires closing/reviewing again.
  if (inFlight.has(key) || d.get().phase !== "idle") return;
  if (!d.actor || !d.authorized()) {
    d.set({ phase: "rejected", message: "cancelForbidden" });
    return;
  }
  if (d.conflict()) {
    d.set({ phase: "rejected", message: "cancelOperationConflict" });
    return;
  }
  if (
    order.id !== d.orderId ||
    !/^[1-9]\d*$/.test(d.orderId) ||
    !Number.isSafeInteger(Number(d.orderId))
  ) {
    d.set({ phase: "rejected", message: "cancelReviewFailed" });
    return;
  }
  const blocked = eligibilityMessage(order);
  if (blocked) {
    d.set({ phase: "rejected", message: blocked });
    return;
  }
  const eligibility = orderCancellationEligibility(order);
  const paid = eligibility.eligible && eligibility.paid;
  const choice = paid ? resolveCancellationFee(feeInput, order.total, feeRule) : null;
  const fee = choice?.valid ? choice.fee : null;
  if (choice && !choice.valid) {
    // Validation only: nothing was sent, the review stays open for a fix.
    d.set({ phase: "idle", message: "cancelFeeInvalid" });
    return;
  }
  inFlight.add(key);
  d.set({ phase: "preflight", message: "cancelChecking" });
  try {
    try {
      const fresh = await d.readOrder(d.orderId);
      if (fresh.id !== d.orderId) throw new Error("Mismatched order");
      const reason = eligibilityMessage(fresh);
      if (reason || fresh.operationSnapshot !== order.operationSnapshot) {
        d.set({ phase: "rejected", message: reason ?? "cancelReviewChanged" });
        return;
      }
      if (!d.authorized() || d.conflict()) {
        d.set({ phase: "rejected", message: "cancelOperationConflict" });
        return;
      }
    } catch {
      d.set({ phase: "rejected", message: "cancelReviewFailed" });
      return;
    }
    try {
      // Synchronous, read-back-verified durable marker BEFORE the only destructive call.
      d.mark("pending");
    } catch {
      d.set({ phase: "uncertain", message: "cancelStorage", isUncertain: true });
      return;
    }
    d.set({ phase: "busy", message: "cancellingOrder" });
    try {
      await d.sendCancel(d.orderId, fee === null ? undefined : { cancellationFee: fee });
    } catch (error) {
      const rejection = cancellationRejection(error);
      if (rejection.isUncertain) {
        d.set({ phase: "uncertain", message: "cancelUncertain", isUncertain: true });
        return;
      }
      try {
        d.clear();
      } catch {
        d.set({ phase: "uncertain", message: "cancelStorage", isUncertain: true });
        return;
      }
      d.set({
        phase: rejection.isConflict ? "conflict" : "rejected",
        message: rejection.key,
        serverMessage: rejection.serverMessage,
        isConflict: rejection.isConflict,
        isPrivacy404: rejection.isPrivacy404,
      });
      await d.invalidate().catch(() => undefined);
      return;
    }
    try {
      d.mark("acknowledged");
    } catch {
      // Pending marker remains conservative on reload; never resend an acknowledged PUT.
    }
    d.set({ phase: "checking", acknowledged: true, isUncertain: true });
    await d.invalidate().catch(() => undefined);
    await observe(d, true);
  } finally {
    inFlight.delete(key);
  }
}

export async function reconcileOrderCancellation(
  d: CancellationDependencies,
  orderId: string,
): Promise<void> {
  const current = d.get();
  const key = flightKey(d);
  if (
    orderId !== d.orderId ||
    inFlight.has(key) ||
    cancellationBusy(current) ||
    !operationCancellationLocked(current) ||
    current.phase === "success"
  )
    return;
  if (!d.authorized()) {
    d.set({ ...current, message: "cancelForbidden", isUncertain: true });
    return;
  }
  inFlight.add(key);
  d.set({ ...current, phase: "checking", message: "cancelChecking", isUncertain: true });
  try {
    await observe(d, current.acknowledged);
  } finally {
    inFlight.delete(key);
  }
}
