import type { TowTruckOrder } from "./towTruckModel";

// Stored in the existing actor/order removal-history slot after a verified
// removal. Used only to name the removed driver (so the same driver is not
// picked again) and to label the review as a replacement. It never blocks an
// assignment: eligibility always comes from a fresh GET of the order.
export interface RemovalReceipt {
  orderId: string;
  driverId: string;
  finance: string;
  service: string;
}
export type RemovalEvidence = RemovalReceipt | "unverified" | null;
export const removalHistoryKey = (actor: string, orderId: string) =>
  `miqwad:removed-driver-history:${actor}:${orderId}`;
export function serviceSnapshot(order: TowTruckOrder): string {
  return JSON.stringify([order.dispatchService, order.intercityDetails.roadId]);
}
export function readRemovalEvidence(actor: string, orderId: string): RemovalEvidence {
  try {
    const raw = sessionStorage.getItem(removalHistoryKey(actor, orderId));
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      value &&
      typeof value === "object" &&
      "orderId" in value &&
      value.orderId === orderId &&
      "driverId" in value &&
      typeof value.driverId === "string" &&
      /^[1-9]\d*$/.test(value.driverId) &&
      Number.isSafeInteger(Number(value.driverId)) &&
      "finance" in value &&
      typeof value.finance === "string" &&
      "service" in value &&
      typeof value.service === "string"
    )
      return { orderId, driverId: value.driverId, finance: value.finance, service: value.service };
    return "unverified";
  } catch {
    return "unverified";
  }
}
