/**
 * @file notificationEvents.ts
 *
 * Pure mapping from a raw SignalR hub event to what a given web dashboard
 * should do with it. No React, no Redux, no transport — easy to reason about
 * and checked offline by scripts/check-notification-events.cjs.
 *
 * Contract: backend docs "Notifications" + "Frontend: Notifications
 * reference" (docs site, v2.0.2 read 2026-12-31, which the owner made the
 * reference for every backend change). Web recipients:
 *  - Admins: tow-truck lifecycle (§2.1–2.6), spare-parts NewOrder (§2.9),
 *    RefundFailed (§2.11), OrderWaitingForDriver (§2.12), AccountRegistered (§2.13).
 *  - Dealers: spare-parts NewOrder / OrderCancelled (§2.9), DealerInvoiceIssued
 *    (§2.8), OrderDeleted (§2.14), PayoutRecorded / PayoutVoided (§2.15).
 *  - Salvage specialists (scrap): salvage NewOrder (§2.1), subscriptions.
 *  - Workshops: subscriptions (§2.12, §2.15), RatingReceived (§2.15).
 *  - Everyone: NewChatMessage (§2.10), own-account events (§2.13), TestNotification.
 *  - Whoever offers a catalogue name (mostly dealers and scrap): ServiceUpdated
 *    (§2.17). Editing only: the backend sends nothing when a name is added.
 * Rules applied here (reference §1.3, §1.4, §3):
 *  1. The quote event has two names: SignalR "OrderWaiting", push
 *     data.event "OrderQuoteReady" → normalised to one name. Customer-only.
 *  2. Admins get "OrderCancelled" both for a real cancellation AND when the
 *     driver left the order. `towTruckDriverId: null` + status 1 (InWaiting)
 *     means the order is still active and needs a new driver.
 *  3. "TripArrived" duplicates "TripArrivedAtPickup" (legacy) → ignored.
 *  4. SignalR-only events are lost while disconnected → callers refetch on
 *     reconnect (see ../hooks/useNotificationsHub.ts).
 *  - NewOrder / OrderCancelled / OrderShipped / OrderCompleted are shared by
 *    several order types → `orderType` (else legacy `type`) is checked first.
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

/** Every event name the server can send on /hubs/notifications (reference §2). */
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
  "OrderWaitingForDriver",
  "RefundFailed",
  "AccountRegistered",
  "DealerInvoiceIssued",
  "OrderDeleted",
  "PayoutRecorded",
  "PayoutVoided",
  "SubscriptionActivated",
  "SubscriptionExpiring",
  "SubscriptionExpired",
  "RatingReceived",
  "NewChatMessage",
  "AccountActivated",
  "AccountDeactivated",
  "PasswordChanged",
  "PhoneNumberChanged",
  "ServiceUpdated",
] as const;

export type HubEventName = (typeof HUB_EVENTS)[number];

/** Push and SignalR use different names for the quote event (reference §3.1). */
export function normalizeEventName(event: string): string {
  return event === "OrderQuoteReady" ? "OrderWaiting" : event;
}

/** Which cached data an event makes stale (see ./notificationRefresh.ts). */
export type RefreshScope =
  | "tow"
  | "salvage"
  | "spareParts"
  | "dealerOrder"
  | "dealerOrderDeleted"
  | "dealerInvoice"
  | "dealerPayout"
  | "subscription"
  | "rating"
  | "registration"
  | "catalogName"
  | "none";

type NotifyItem = Omit<NotificationItem, "id" | "isRead" | "sentAt">;

/** What the dashboard does with one event. */
export type EventDecision =
  /**
   * Show a toast + bell entry, then refresh `scope`. `signOut`: the account
   * was deactivated — sign the user out and show the note (reference §2.13).
   */
  | { action: "notify"; item: NotifyItem; scope: RefreshScope; signOut?: true }
  /** Data changed but there is nothing to tell the user (e.g. OrderShipped). */
  | { action: "refresh"; scope: RefreshScope; orderId?: string }
  /** Duplicate, unrelated to this dashboard, or malformed. */
  | { action: "ignore" };

type Payload = Record<string, unknown>;

const IGNORE: EventDecision = { action: "ignore" };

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

/** True when the payload names no order type, or names `expected`. */
function isType(p: Payload, expected: number): boolean {
  const type = orderTypeOf(p);
  return type === undefined || type === expected;
}

const TOW = ORDER_TYPE_MAP.TowTruck.number;
const SALVAGE = ORDER_TYPE_MAP.Salvage.number;
const SPARE_PARTS = ORDER_TYPE_MAP.SpareParts.number;

function towHref(orderId: string | undefined): string | undefined {
  return orderId ? `/admin/tow-truck/${orderId}` : undefined;
}

/** Fields every notification takes from a payload when present. */
function common(
  event: string,
  p: Payload,
): Pick<NotifyItem, "event" | "serverTitle" | "serverBody"> {
  return { event, serverTitle: text(p.title), serverBody: text(p.body) };
}

function notify(item: NotifyItem, scope: RefreshScope): EventDecision {
  return { action: "notify", item, scope };
}

function towItem(
  kind: NotificationKind,
  tone: NotificationTone,
  event: string,
  p: Payload,
  extra: Partial<NotificationItem> = {},
): EventDecision {
  const orderId = idText(p.orderId);
  if (!orderId) return IGNORE;
  // Tow events only; a different explicit type is not ours.
  if (!isType(p, TOW)) return IGNORE;
  return notify(
    {
      ...common(event, p),
      kind,
      tone,
      orderId,
      orderNumber: text(p.orderNumber),
      driverName: text(p.driverName),
      href: towHref(orderId),
      // Same event for the same order (+ trip) twice in a row is one fact.
      dedupeKey: [event, orderId, idText(p.tripId) ?? "", kind].join(":"),
      ...extra,
    },
    "tow",
  );
}

function testItem(event: string, raw: unknown): EventDecision {
  const p = asPayload(raw);
  const serverTitle = text(p.title);
  const serverBody = text(p.message);
  return notify(
    {
      kind: "test",
      tone: "info",
      event,
      serverTitle,
      serverBody,
      dedupeKey: [event, serverTitle ?? "", serverBody ?? "", text(p.sentAt) ?? ""].join(":"),
    },
    "none",
  );
}

/** Admin: new spare-parts (basket) order (§2.9 "Admins" row). */
function sparePartsNewOrder(event: string, p: Payload): EventDecision {
  const orderId = idText(p.orderId);
  if (!orderId) return IGNORE;
  return notify(
    {
      ...common(event, p),
      kind: "sparePartsNewOrder",
      tone: "info",
      orderId,
      orderNumber: text(p.orderNumber),
      amount: amount(p.totalPrice),
      customerName: text(p.customerName),
      // Admin orders page opens the order's detail from `?order=`.
      href: `/admin/orders?order=${orderId}`,
      dedupeKey: [event, orderId].join(":"),
    },
    "spareParts",
  );
}

/** Admin dashboard ("Admins" rows of §2). */
function decideForAdmin(event: string, p: Payload): EventDecision {
  switch (event) {
    case "NewOrder":
      if (orderTypeOf(p) === SPARE_PARTS) return sparePartsNewOrder(event, p);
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
    case "OrderWaitingForDriver":
      return towItem("towWaitingForDriver", "warning", event, p);
    case "RefundFailed": {
      // §2.11: one per order (cancel again to retry), or a failed basket
      // checkout with no order at all (charge id only).
      const orderId = idText(p.orderId);
      const isTow = orderId !== undefined && isType(p, TOW);
      return notify(
        {
          ...common(event, p),
          kind: "refundFailed",
          tone: "danger",
          orderId,
          orderNumber: text(p.orderNumber),
          amount: amount(p.amount),
          href: isTow ? towHref(orderId) : undefined,
          dedupeKey: [event, orderId ?? "", text(p.chargeId) ?? ""].join(":"),
        },
        isTow ? "tow" : "none",
      );
    }
    case "AccountRegistered": {
      const userId = idText(p.userId);
      return notify(
        {
          ...common(event, p),
          kind: "accountRegistered",
          tone: "info",
          personName: text(p.fullName),
          href: userId ? `/admin/users/${userId}` : undefined,
          dedupeKey: [event, userId ?? text(p.fullName) ?? ""].join(":"),
        },
        "registration",
      );
    }
    case "OrderShipped":
      // Customer-only today; if it ever reaches admins the order moved — refresh quietly.
      return { action: "refresh", orderId: idText(p.orderId), scope: "tow" };
    default:
      // TripArrived (legacy duplicate), customer/driver-only events, unknown names.
      return IGNORE;
  }
}

/** Dealer dashboard — spare-parts orders, invoices and payouts (§2.8, §2.9, §2.14, §2.15). */
function decideForDealer(event: string, p: Payload): EventDecision {
  const orderId = idText(p.orderId);
  const orderHref = orderId ? `/provider/dealer/orders/${orderId}` : undefined;
  switch (event) {
    case "NewOrder":
      if (!orderId || !isType(p, SPARE_PARTS)) return IGNORE;
      return notify(
        {
          ...common(event, p),
          kind: "dealerNewOrder",
          tone: "info",
          orderId,
          orderNumber: text(p.orderNumber),
          itemsCount: amount(p.itemsCount),
          href: orderHref,
          dedupeKey: [event, orderId].join(":"),
        },
        "dealerOrder",
      );
    case "OrderCancelled":
      if (!orderId || !isType(p, SPARE_PARTS)) return IGNORE;
      return notify(
        {
          ...common(event, p),
          kind: "dealerOrderCancelled",
          tone: "danger",
          orderId,
          orderNumber: text(p.orderNumber),
          href: orderHref,
          dedupeKey: [event, orderId].join(":"),
        },
        "dealerOrder",
      );
    case "OrderDeleted":
      if (!orderId) return IGNORE;
      // §2.14: the order can no longer be opened → no link, lists refresh.
      return notify(
        {
          ...common(event, p),
          kind: "dealerOrderDeleted",
          tone: "danger",
          orderId,
          orderNumber: text(p.orderNumber),
          dedupeKey: [event, orderId].join(":"),
        },
        "dealerOrderDeleted",
      );
    case "DealerInvoiceIssued": {
      const invoiceId = idText(p.invoiceId);
      if (!invoiceId) return IGNORE;
      return notify(
        {
          ...common(event, p),
          kind: "invoiceIssued",
          tone: "success",
          orderNumber: text(p.orderNumber),
          amount: amount(p.totalPrice),
          href: `/provider/dealer/invoices/${invoiceId}`,
          dedupeKey: [event, invoiceId].join(":"),
        },
        "dealerInvoice",
      );
    }
    case "PayoutRecorded":
    case "PayoutVoided": {
      const payoutId = idText(p.payoutId);
      return notify(
        {
          ...common(event, p),
          kind: event === "PayoutRecorded" ? "payoutRecorded" : "payoutVoided",
          tone: event === "PayoutRecorded" ? "success" : "warning",
          amount: amount(p.amount),
          note: text(p.voidReason),
          href: "/provider/dealer/dues",
          dedupeKey: [event, payoutId ?? text(p.reference) ?? ""].join(":"),
        },
        "dealerPayout",
      );
    }
    default:
      return IGNORE;
  }
}

/** Workshop / scrap subscription events (§2.12, §2.15). */
function subscriptionItem(
  audience: "workshop" | "scrap",
  event: string,
  p: Payload,
): EventDecision {
  const kind: NotificationKind =
    event === "SubscriptionActivated"
      ? "subscriptionActivated"
      : event === "SubscriptionExpiring"
        ? "subscriptionExpiring"
        : "subscriptionExpired";
  const tone: NotificationTone =
    kind === "subscriptionActivated"
      ? "success"
      : kind === "subscriptionExpiring"
        ? "warning"
        : "danger";
  return notify(
    {
      ...common(event, p),
      kind,
      tone,
      href: `/provider/${audience}/subscription`,
      dedupeKey: [event, idText(p.subscriptionId) ?? "", text(p.endDate) ?? ""].join(":"),
    },
    "subscription",
  );
}

const SUBSCRIPTION_EVENTS = new Set([
  "SubscriptionActivated",
  "SubscriptionExpiring",
  "SubscriptionExpired",
]);

/** Salvage specialist (scrap) dashboard — salvage NewOrder (§2.1) + subscriptions. */
function decideForScrap(event: string, p: Payload): EventDecision {
  if (SUBSCRIPTION_EVENTS.has(event)) return subscriptionItem("scrap", event, p);
  if (event !== "NewOrder") return IGNORE;
  const type = orderTypeOf(p);
  if (type !== undefined && type !== SALVAGE) return IGNORE;
  const orderId = idText(p.orderId);
  if (!orderId) return IGNORE;
  return notify(
    {
      ...common(event, p),
      kind: "salvageNewOrder",
      tone: "info",
      orderId,
      orderNumber: text(p.orderNumber),
      customerName: text(p.customerName),
      vehicle: vehicle(p),
      pieces: pieces(p.piecesName),
      href: `/provider/scrap/part-requests/${orderId}`,
      dedupeKey: [event, orderId].join(":"),
    },
    "salvage",
  );
}

/** Workshop dashboard — subscriptions + first rating (§2.12, §2.15). */
function decideForWorkshop(event: string, p: Payload): EventDecision {
  if (SUBSCRIPTION_EVENTS.has(event)) return subscriptionItem("workshop", event, p);
  if (event !== "RatingReceived") return IGNORE;
  return notify(
    {
      ...common(event, p),
      kind: "ratingReceived",
      tone: "info",
      rating: amount(p.rating),
      href: "/provider/workshop/account",
      dedupeKey: [event, idText(p.ratingId) ?? ""].join(":"),
    },
    "rating",
  );
}

/** Dashboards that have a conversations page (chat module). */
const CHAT_PAGES: Partial<Record<LiveNotificationAudience, string>> = {
  workshop: "/provider/workshop/conversations",
  scrap: "/provider/scrap/conversations",
};

/** Where each dashboard shows the items that carry a catalogue name. */
const CATALOG_NAME_PAGES: Partial<Record<LiveNotificationAudience, string>> = {
  dealer: "/provider/dealer/products",
  scrap: "/provider/scrap/parts",
  admin: "/admin/names",
};

/** Events every signed-in user can receive (§2.10, §2.13, §2.17). */
function decideForAnyone(
  audience: LiveNotificationAudience,
  event: string,
  p: Payload,
): EventDecision | undefined {
  switch (event) {
    case "NewChatMessage": {
      // Never contains the message text; the chat itself arrives on the chat
      // hub. Hidden while the conversations page is open (see the hook).
      const conversationId = idText(p.conversationId);
      return notify(
        {
          ...common(event, p),
          kind: "chatMessage",
          tone: "info",
          personName: text(p.senderName),
          conversationId,
          href: CHAT_PAGES[audience],
          dedupeKey: [event, idText(p.messageId) ?? conversationId ?? ""].join(":"),
        },
        "none",
      );
    }
    case "AccountActivated":
    case "PasswordChanged":
    case "PhoneNumberChanged": {
      const kind: NotificationKind =
        event === "AccountActivated"
          ? "accountActivated"
          : event === "PasswordChanged"
            ? "passwordChanged"
            : "phoneChanged";
      return notify(
        {
          ...common(event, p),
          kind,
          tone: kind === "accountActivated" ? "success" : "warning",
          dedupeKey: [event, text(p.changedAt) ?? ""].join(":"),
        },
        "none",
      );
    }
    case "ServiceUpdated": {
      // The body already lists every change, one per line. `changes` is part of
      // the key so two different edits of one name are both shown.
      const serviceId = idText(p.serviceId);
      if (!serviceId) return IGNORE;
      return notify(
        {
          ...common(event, p),
          kind: "catalogNameUpdated",
          tone: "info",
          catalogName: text(p.serviceName),
          href: CATALOG_NAME_PAGES[audience],
          dedupeKey: [event, serviceId, JSON.stringify(p.changes ?? "")].join(":"),
        },
        "catalogName",
      );
    }
    case "AccountDeactivated":
      return {
        action: "notify",
        item: {
          ...common(event, p),
          kind: "accountDeactivated",
          tone: "danger",
          note: text(p.note),
          dedupeKey: event,
        },
        scope: "none",
        signOut: true,
      };
    default:
      return undefined;
  }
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
  const shared = decideForAnyone(audience, event, payload);
  if (shared) return shared;
  switch (audience) {
    case "admin":
      return decideForAdmin(event, payload);
    case "dealer":
      return decideForDealer(event, payload);
    case "scrap":
      return decideForScrap(event, payload);
    case "workshop":
      return decideForWorkshop(event, payload);
  }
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
