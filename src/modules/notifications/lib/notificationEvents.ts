/**
 * @file notificationEvents.ts
 *
 * Pure mapping from a raw SignalR hub event to what a given web dashboard
 * should do with it. No React, no Redux, no transport — easy to reason about
 * and checked offline by scripts/check-notification-events.cjs.
 *
 * Contract: backend "Frontend: Notifications reference" (backend main a3eb13d,
 * 2026-12-17). Rules applied here (reference §1.3, §1.4, §3):
 *  1. The quote event has two names: SignalR "OrderWaiting", push
 *     data.event "OrderQuoteReady" → normalised to one name. Customer-only,
 *     so no web dashboard shows it today.
 *  2. Admins get "OrderCancelled" both for a real cancellation AND when the
 *     driver left the order. `towTruckDriverId: null` + status 1 (InWaiting)
 *     means the order is still active and needs a new driver.
 *  3. "TripArrived" duplicates "TripArrivedAtPickup" (legacy) → ignored.
 *  4. SignalR-only events are lost while disconnected → callers refetch on
 *     reconnect (see ../hooks/useNotificationsHub.ts).
 *  - Every order event carries `orderType` (number); older builds only had
 *    `type` on NewOrder → `orderType` first, `type` as fallback.
 *  - Events that also push carry `title`/`body` already in the connection's
 *    language → kept as `serverTitle`/`serverBody` and shown as-is; the
 *    local text in ./notificationText.ts is only the fallback.
 */
import { ORDER_STATUS_MAP, ORDER_TYPE_MAP } from "@modules/orders/lib/orderEnums";
import type {
  LiveNotificationAudience,
  NotificationItem,
  NotificationKind,
  NotificationTone,
} from "../types";

/** Every event name the server can send on /hubs/notifications. */
export const HUB_EVENTS = [
  "NewOrder",
  "OrderWaiting",
  "OrderQuoteReady",
  "OrderPaid",
  "OrderReady",
  "OrderShipped",
  "OrderAssigned",
  "OrderUnassigned",
  "TripArrivedAtPickup",
  "TripArrived",
  "TripLoaded",
  "TripConfirmationRequested",
  "OrderCompleted",
  "TripCancelled",
  "OrderCancelled",
  "NewRequestQuotation",
  "TestNotification",
] as const;

export type HubEventName = (typeof HUB_EVENTS)[number];

/** Push and SignalR use different names for the quote event (reference §3.1). */
export function normalizeEventName(event: string): string {
  return event === "OrderQuoteReady" ? "OrderWaiting" : event;
}

/** What the dashboard does with one event. */
export type EventDecision =
  /** Show a toast + bell entry, then refresh the related data. */
  | { action: "notify"; item: Omit<NotificationItem, "id" | "isRead" | "sentAt"> }
  /** Data changed but there is nothing to tell the user (e.g. OrderShipped). */
  | { action: "refresh"; orderId?: string; orderType: "tow" | "salvage" }
  /** Duplicate, unrelated to this dashboard, or malformed. */
  | { action: "ignore" };

type Payload = Record<string, unknown>;

function asPayload(value: unknown): Payload {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Payload) : {};
}

/** Accepts the numeric/string ids the backend sends; rejects 0, negatives and junk. */
function idText(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === "string" && /^[1-9]\d*$/.test(value.trim())) return value.trim();
  return undefined;
}

function text(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function amount(value: unknown): number | undefined {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

function vehicle(p: Payload): string | undefined {
  const parts = [text(p.brandName), text(p.brandModel), text(p.brandYear)].filter(Boolean);
  return parts.length ? parts.join(" ") : undefined;
}

function pieces(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    const names = value.map(text).filter(Boolean);
    return names.length ? names.join("، ") : undefined;
  }
  return text(value);
}

/** Order type number (`orderType`, else legacy `type`); undefined when absent. */
function orderTypeOf(p: Payload): number | undefined {
  for (const value of [p.orderType, p.type]) {
    const n = amount(value);
    if (n !== undefined && Number.isInteger(n)) return n;
  }
  return undefined;
}

const TOW = ORDER_TYPE_MAP.TowTruck.number;
const SALVAGE = ORDER_TYPE_MAP.Salvage.number;

function towHref(orderId: string | undefined): string | undefined {
  return orderId ? `/admin/tow-truck/${orderId}` : undefined;
}

function salvageHref(orderId: string | undefined): string | undefined {
  return orderId ? `/provider/scrap/part-requests/${orderId}` : undefined;
}

function towItem(
  kind: NotificationKind,
  tone: NotificationTone,
  event: string,
  p: Payload,
  extra: Partial<NotificationItem> = {},
): EventDecision {
  const orderId = idText(p.orderId);
  if (!orderId) return { action: "ignore" };
  // Admins only get tow events today; a different explicit type is not ours.
  const type = orderTypeOf(p);
  if (type !== undefined && type !== TOW) return { action: "ignore" };
  return {
    action: "notify",
    item: {
      kind,
      tone,
      event,
      orderId,
      orderNumber: text(p.orderNumber),
      driverName: text(p.driverName),
      serverTitle: text(p.title),
      serverBody: text(p.body),
      href: towHref(orderId),
      // Same event for the same order (+ trip) twice in a row is one fact.
      dedupeKey: [event, orderId, idText(p.tripId) ?? "", kind].join(":"),
      ...extra,
    },
  };
}

function testItem(event: string, raw: unknown): EventDecision {
  const p = asPayload(raw);
  const serverTitle = text(p.title);
  const serverBody = text(p.message);
  return {
    action: "notify",
    item: {
      kind: "test",
      tone: "info",
      event,
      serverTitle,
      serverBody,
      dedupeKey: [event, serverTitle ?? "", serverBody ?? "", text(p.sentAt) ?? ""].join(":"),
    },
  };
}

/** Admin dashboard — the tow-truck operations center ("Admins" rows of §2). */
function decideForAdmin(event: string, p: Payload): EventDecision {
  switch (event) {
    case "NewOrder":
      return towItem("towNewOrder", "info", event, p, {
        customerName: text(p.customerName),
        vehicle: vehicle(p),
      });
    case "OrderPaid":
      return towItem("towPaid", "success", event, p, { amount: amount(p.totalPrice) });
    case "OrderReady":
      return towItem("towAccepted", "success", event, p);
    case "TripArrivedAtPickup":
      return towItem("towArrivedPickup", "info", event, p);
    case "TripLoaded":
      return towItem("towLoaded", "info", event, p);
    case "TripConfirmationRequested":
      return towItem("towConfirmationRequested", "info", event, p);
    case "OrderCompleted":
      return towItem("towCompleted", "success", event, p);
    case "TripCancelled":
      return p.cancelledByDriver === true
        ? towItem("towTripCancelledByDriver", "warning", event, p)
        : towItem("towTripCancelledByAdmin", "warning", event, p);
    case "OrderCancelled": {
      // Reference §3.2: driver left ≠ cancelled. Only when the key is present
      // AND null with status InWaiting — a missing key is a real cancellation.
      const driverLeft =
        "towTruckDriverId" in p &&
        p.towTruckDriverId === null &&
        amount(p.status) === ORDER_STATUS_MAP.InWaiting.number;
      return driverLeft
        ? towItem("towDriverLeft", "warning", event, p)
        : towItem("towOrderCancelled", "danger", event, p);
    }
    case "OrderShipped":
      // Customer-only today; if it ever reaches admins the order moved — refresh quietly.
      return { action: "refresh", orderId: idText(p.orderId), orderType: "tow" };
    default:
      // TripArrived (legacy duplicate), customer/driver-only events, unknown names.
      return { action: "ignore" };
  }
}

/** Salvage specialist (scrap) dashboard — salvage NewOrder (§2.1). */
function decideForScrap(event: string, p: Payload): EventDecision {
  if (event !== "NewOrder") return { action: "ignore" };
  const type = orderTypeOf(p);
  if (type !== undefined && type !== SALVAGE) return { action: "ignore" };
  const orderId = idText(p.orderId);
  if (!orderId) return { action: "ignore" };
  return {
    action: "notify",
    item: {
      kind: "salvageNewOrder",
      tone: "info",
      event,
      orderId,
      customerName: text(p.customerName),
      vehicle: vehicle(p),
      pieces: pieces(p.piecesName),
      href: salvageHref(orderId),
      dedupeKey: [event, orderId].join(":"),
    },
  };
}

/**
 * Decides what `audience` does with a raw hub event. `TestNotification`
 * (POST /api/notifications/test/signalr-broadcast) is shown in every
 * dashboard so the connection can be verified end to end.
 */
export function decideNotification(
  audience: LiveNotificationAudience,
  rawEvent: string,
  rawPayload: unknown,
): EventDecision {
  const event = normalizeEventName(rawEvent);
  if (event === "TestNotification") return testItem(event, rawPayload);
  const payload = asPayload(rawPayload);
  if (audience === "admin") return decideForAdmin(event, payload);
  if (audience === "scrap") return decideForScrap(event, payload);
  // Dealer / workshop: the backend defines no events for them yet.
  return { action: "ignore" };
}

/** Kinds that change which driver is on an order (driver lists must refresh). */
export const DRIVER_CHANGING_KINDS: ReadonlySet<NotificationKind> = new Set<NotificationKind>([
  "towAccepted",
  "towCompleted",
  "towTripCancelledByDriver",
  "towTripCancelledByAdmin",
  "towDriverLeft",
  "towOrderCancelled",
]);
