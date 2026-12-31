/**
 * @file notificationText.ts
 *
 * Title/body of a notification. The backend's own `title`/`body` (sent in
 * the hub connection's language, reference §1.3) win when present — "show
 * them as they arrive". Otherwise (SignalR-only events such as NewOrder, or
 * an older backend build) the text is built from `kind` + params in the
 * current UI language.
 */
import type { TFunction } from "i18next";
import type { NotificationItem } from "../types";

export interface NotificationText {
  title: string;
  body: string;
}

const amountFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Keeps "#20079" in one left-to-right run inside Arabic text; without the
 * isolate the bidi algorithm renders it as "20079#" next to punctuation.
 */
function isolateOrderNumbers(value: string): string {
  return value.replace(/#\s?(\d+)/g, "\u2066#$1\u2069");
}

/** "#20079" when the backend sent a number; empty otherwise. */
function numberLabel(item: NotificationItem): string {
  return item.orderNumber ? isolateOrderNumbers(`#${item.orderNumber.replace(/^#/, "")}`) : "";
}

export function notificationText(item: NotificationItem, t: TFunction): NotificationText {
  if (item.serverTitle && item.serverBody) {
    return { title: item.serverTitle, body: isolateOrderNumbers(item.serverBody) };
  }
  const k = (key: string) => `notifications.events.${key}`;
  const number = numberLabel(item);
  // Variants without the number / driver keep the sentence natural when the
  // payload omits them (e.g. OrderCompleted only carries orderId).
  const withNumber = (key: string, params: Record<string, string> = {}) =>
    t(k(number ? `${key}Body` : `${key}BodyNoNumber`), { number, ...params });

  switch (item.kind) {
    case "towNewOrder": {
      const details = [item.customerName, item.vehicle].filter(Boolean).join(" · ");
      return {
        title: t(k("towNewOrderTitle")),
        body: details ? t(k("towNewOrderBody"), { details }) : t(k("towNewOrderBodyNoDetails")),
      };
    }
    case "towPaid":
      return {
        title: t(k("towPaidTitle")),
        body:
          item.amount !== undefined
            ? withNumber("towPaidAmount", { amount: amountFormatter.format(item.amount) })
            : withNumber("towPaid"),
      };
    case "towArrivedPickup":
    case "towLoaded":
      return {
        title: t(k(`${item.kind}Title`)),
        body: item.driverName
          ? withNumber(`${item.kind}Driver`, { driver: item.driverName })
          : withNumber(item.kind),
      };
    case "towAccepted":
    case "towConfirmationRequested":
    case "towCompleted":
    case "towTripCancelledByDriver":
    case "towTripCancelledByAdmin":
    case "towDriverLeft":
    case "towOrderCancelled":
      return { title: t(k(`${item.kind}Title`)), body: withNumber(item.kind) };
    case "towWaitingForDriver":
    case "sparePartsNewOrder":
    case "dealerOrderCancelled":
    case "dealerOrderDeleted":
    case "invoiceIssued":
      return { title: t(k(`${item.kind}Title`)), body: withNumber(item.kind) };
    case "refundFailed":
      return {
        title: t(k("refundFailedTitle")),
        body: t(k(item.orderNumber ? "refundFailedBody" : "refundFailedBodyShort"), { number }),
      };
    case "dealerNewOrder":
      return {
        title: t(k("dealerNewOrderTitle")),
        body:
          item.itemsCount !== undefined
            ? withNumber("dealerNewOrderCount", { count: String(item.itemsCount) })
            : withNumber("dealerNewOrder"),
      };
    case "payoutRecorded":
    case "payoutVoided":
      return {
        title: t(k(`${item.kind}Title`)),
        body:
          item.amount !== undefined
            ? t(k(`${item.kind}Body`), { amount: amountFormatter.format(item.amount) })
            : t(k(`${item.kind}BodyShort`)),
      };
    case "ratingReceived":
      return {
        title: t(k("ratingReceivedTitle")),
        body:
          item.rating !== undefined
            ? t(k("ratingReceivedBody"), { rating: String(item.rating) })
            : t(k("ratingReceivedBodyShort")),
      };
    case "chatMessage":
    case "accountRegistered":
      return {
        title: t(k(`${item.kind}Title`)),
        body: item.personName
          ? t(k(`${item.kind}Body`), { name: item.personName })
          : t(k(`${item.kind}BodyShort`)),
      };
    case "catalogNameUpdated":
      return {
        title: t(k("catalogNameUpdatedTitle")),
        body: item.catalogName
          ? t(k("catalogNameUpdatedBody"), { name: item.catalogName })
          : t(k("catalogNameUpdatedBodyShort")),
      };
    case "accountDeactivated":
      return {
        title: t(k("accountDeactivatedTitle")),
        body: item.note
          ? t(k("accountDeactivatedBody"), { note: item.note })
          : t(k("accountDeactivatedBodyShort")),
      };
    case "subscriptionActivated":
    case "subscriptionExpiring":
    case "subscriptionExpired":
    case "accountActivated":
    case "passwordChanged":
    case "phoneChanged":
      return { title: t(k(`${item.kind}Title`)), body: t(k(`${item.kind}Body`)) };
    case "salvageNewOrder": {
      const details = [item.pieces, item.vehicle].filter(Boolean).join(" · ");
      return {
        title: t(k("salvageNewOrderTitle")),
        body: details
          ? t(k("salvageNewOrderBody"), { details })
          : t(k("salvageNewOrderBodyNoDetails")),
      };
    }
    case "test":
      return {
        title: item.serverTitle ?? t(k("testTitle")),
        body: item.serverBody ?? t(k("testBody")),
      };
  }
}
