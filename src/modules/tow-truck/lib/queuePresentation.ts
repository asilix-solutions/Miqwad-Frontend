/**
 * Read-only presentation of one tow order in the queue and the quick preview.
 * Built on the same journey stages as the order workspace so the list, the
 * preview and the workspace always tell the same story. Nothing here grants
 * or blocks an operation; eligibility stays in the workspace hooks.
 */
import { journeyStage, type JourneyStage } from "./orderJourney";
import type { TowTruckOrder } from "./towTruckModel";

/** Visual weight of the «الإجراء التالي» link. */
export type QueueActionTone = "action" | "follow" | "warning" | "view";

export type QueueNextAction =
  | "prepareOffer"
  | "chooseDriver"
  | "followPayment"
  | "checkPayment"
  | "followTransport"
  | "checkOrder"
  | "viewOrder";

/** Payment word shown beside the amount; never inferred from the amount. */
export type QueuePayment = "pending" | "paid" | "failed" | "refunded" | "unknown";

/** Driver state word shown beside the driver's name. */
export type QueueDriverState = "none" | "selected" | "assigned" | "unknown";

export interface QueueRowModel {
  stage: JourneyStage;
  action: QueueNextAction;
  tone: QueueActionTone;
  payment: QueuePayment;
  driver: QueueDriverState;
  /** InterCity routes carry a fixed price before an offer exists. */
  fixedPrice: boolean;
}

function nextAction(
  order: TowTruckOrder,
  stage: JourneyStage,
  held: boolean,
): Pick<QueueRowModel, "action" | "tone"> {
  // A local operation that is still settling (assign / remove / cancel) must be
  // reviewed inside the order before anyone acts on it from the list.
  if (held || stage === "unknown" || order.dispatchService === "unknown")
    return { action: "checkOrder", tone: "warning" };
  switch (stage) {
    case "prepare":
      return order.dispatchService === "intercity"
        ? { action: "chooseDriver", tone: "action" }
        : { action: "prepareOffer", tone: "action" };
    case "awaitingPayment":
    case "paymentFailed":
      return { action: "followPayment", tone: "follow" };
    case "paymentUnverified":
      return { action: "checkPayment", tone: "warning" };
    case "paid":
    case "inTransit":
      return { action: "followTransport", tone: "follow" };
    default:
      return { action: "viewOrder", tone: "view" };
  }
}

function paymentWord(order: TowTruckOrder): QueuePayment {
  if (!order.paymentStatusValid) return "unknown";
  switch (order.paymentCode) {
    case 1:
      return "pending";
    case 2:
      return "paid";
    case 3:
      return "failed";
    case 4:
      return "refunded";
    default:
      return "unknown";
  }
}

function driverWord(order: TowTruckOrder, stage: JourneyStage): QueueDriverState {
  if (order.assignment === "unassigned") return "none";
  if (order.assignment === "unknown") return "unknown";
  // Before payment the driver is only chosen for the offer; after payment the job is assigned.
  return stage === "paid" || stage === "inTransit" || stage === "completed"
    ? "assigned"
    : "selected";
}

export function queueRowModel(order: TowTruckOrder, held = false): QueueRowModel {
  const stage = journeyStage(order);
  return {
    stage,
    ...nextAction(order, stage, held),
    payment: paymentWord(order),
    driver: driverWord(order, stage),
    fixedPrice: order.dispatchService === "intercity",
  };
}

/**
 * Pickup → drop-off labels. InterCity shows the verified city names; when a
 * city snapshot is missing the recorded address is shown instead (never
 * presented as a city). IntraCity shows the address titles.
 */
export function queueRoute(order: TowTruckOrder): { from: string | null; to: string | null } {
  const fromAddress = order.origin.title ?? order.origin.description;
  const toAddress = order.destination.title ?? order.destination.description;
  if (order.isInterCity)
    return {
      from: order.intercityDetails.originCityName ?? fromAddress,
      to: order.intercityDetails.destinationCityName ?? toAddress,
    };
  return { from: fromAddress, to: toAddress };
}
