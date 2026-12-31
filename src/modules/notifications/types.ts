/**
 * @file Data layer types for the Notifications module.
 *
 * Defines the core models for notification templates, sent messages,
 * channels, audiences, and status states (admin send-notification feature —
 * see src/modules/admin/{api,hooks}/*.ts, src/modules/admin/components/notifications/).
 *
 * Also holds the LIVE session-notifications shapes (`NotificationItem`,
 * `NotificationsConnectionStatus`) used by the dashboards' notification
 * bell/toast/page — see ../store/notificationsSlice.ts,
 * ../api/notificationsHub.ts and ../lib/notificationEvents.ts.
 *
 * Backend contract (docs site "Notifications" + "Frontend: Notifications
 * reference", snapshot 2026-12-22): SignalR hub `/hubs/notifications?lang=ar|en`
 * (JWT), server→client events only, camelCase payloads, numeric enums,
 * `orderType` on every order event, `title`/`body` on events that also push.
 * Which dashboard gets which event: ./lib/notificationEvents.ts. There is
 * still no notification history API (no id / read state), so items are
 * session-only: `id` is generated client-side and `isRead` lives in Redux.
 *
 * @module modules/notifications/types
 */

export type NotificationChannel = "in_app" | "push" | "email" | "sms";
export type NotificationAudience = "all" | "customers" | "providers";
export type NotificationStatus = "pending" | "sent" | "failed";

export interface NotificationTemplate {
  id: string;
  nameAr: string;
  nameEn: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  variables: string[];
  channel: NotificationChannel;
  isActive: boolean;
}

export interface SentNotification {
  id: string;
  templateId?: string | null;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  audience: NotificationAudience;
  channel: NotificationChannel;
  status: NotificationStatus;
  sentAt: string;
  recipientsCount: number;
}

// ── Live session notifications (every dashboard's bell/toast/page) ────────────

/** Which web dashboard shell owns the hub connection in this tab. */
export type LiveNotificationAudience = "admin" | "scrap" | "dealer" | "workshop";

/**
 * UI meaning of a received hub event. One kind per message the user can read.
 * Text: the payload's own `title`/`body` when sent (already in the user's
 * language); otherwise built from `kind` + params in the UI language (e.g.
 * SignalR-only NewOrder carries no text).
 */
export type NotificationKind =
  | "towNewOrder"
  | "towPaid"
  | "towAccepted"
  | "towArrivedPickup"
  | "towLoaded"
  | "towConfirmationRequested"
  | "towCompleted"
  | "towTripCancelledByDriver"
  | "towTripCancelledByAdmin"
  | "towDriverLeft"
  | "towOrderCancelled"
  | "towWaitingForDriver"
  | "refundFailed"
  | "accountRegistered"
  | "sparePartsNewOrder"
  | "salvageNewOrder"
  | "dealerNewOrder"
  | "dealerOrderCancelled"
  | "dealerOrderDeleted"
  | "invoiceIssued"
  | "payoutRecorded"
  | "payoutVoided"
  | "subscriptionActivated"
  | "subscriptionExpiring"
  | "subscriptionExpired"
  | "ratingReceived"
  | "chatMessage"
  | "accountActivated"
  | "accountDeactivated"
  | "passwordChanged"
  | "phoneChanged"
  | "catalogNameUpdated"
  | "test";

/** Visual tone of a notification (icon colour in toast / bell / page). */
export type NotificationTone = "info" | "success" | "warning" | "danger";

export interface NotificationItem {
  /** Generated client-side (crypto.randomUUID) — hub payloads carry no id. */
  id: string;
  kind: NotificationKind;
  /** Hub event name as received (after alias normalisation), for diagnostics. */
  event: string;
  tone: NotificationTone;
  orderId?: string;
  /** Business order number as sent by the backend (shown as «#…»). */
  orderNumber?: string;
  /** SAR amount (OrderPaid / NewOrder / invoice totalPrice, refund or payout amount). */
  amount?: number;
  /** Pieces this dealer sold in a spare-parts order (dealer NewOrder `itemsCount`). */
  itemsCount?: number;
  /** Stars 1..5 (workshop RatingReceived). */
  rating?: number;
  /** Chat sender or newly registered user's name. */
  personName?: string;
  /** Current catalogue name after an admin edit (ServiceUpdated). */
  catalogName?: string;
  /** Admin's text shown word for word: deactivation note, payout void reason. */
  note?: string;
  /** NewChatMessage conversation id (the message text is never sent). */
  conversationId?: string;
  driverName?: string;
  customerName?: string;
  /** Vehicle summary for new-order events, e.g. "Toyota Camry 2020". */
  vehicle?: string;
  /** Requested part names (salvage NewOrder). */
  pieces?: string;
  /**
   * Ready-made text from the SignalR payload (`title`/`body`), already in the
   * hub connection's language (`?lang=`). Present on every event that also
   * sends a push; shown as-is when present (backend reference §1.3).
   */
  serverTitle?: string;
  serverBody?: string;
  /** In-app deep link opened from the toast / bell row. */
  href?: string;
  /** ISO 8601 receive time (client clock). */
  sentAt: string;
  /** Collapses duplicate deliveries of the same event (see notificationsSlice). */
  dedupeKey: string;
  /** Client-side only — there is no backend read-state. */
  isRead: boolean;
}

export type NotificationsConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";
