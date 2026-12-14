/** Read-only presentation: restrictions never confer permission to perform an operation. */
import type { TowTruckOrder } from "./towTruckModel";
import { initialAssignmentBlock } from "./dispatchModel";

export function previewRestrictions(order: TowTruckOrder): string[] {
  const warnings = new Set<string>();
  if (order.dispatchService === "unknown") warnings.add("r2ServiceUnverified");
  if (!order.status) warnings.add("statusUnknown");
  if (order.assignment === "unknown") warnings.add("driverStateUnknown");
  if (!order.paymentStatus) warnings.add("p3rPaymentUnknown");
  if (order.missingTrip) warnings.add("checkHint");
  if (order.sameLocations) warnings.add("sameLocations");
  for (const point of [order.origin, order.destination]) {
    if (point.quality === "missing") warnings.add("locationMissing");
    if (point.quality === "invalid") warnings.add("locationInvalid");
    if (point.quality === "suspect") warnings.add("locationSuspect");
  }
  if (order.assignment === "unassigned" && order.status === "InWaiting") {
    const blocked = initialAssignmentBlock(order);
    if (blocked) warnings.add(blocked);
  }
  return [...warnings];
}
