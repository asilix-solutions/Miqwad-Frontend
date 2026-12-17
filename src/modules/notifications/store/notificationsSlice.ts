/**
 * @file notificationsSlice.ts
 *
 * Session-only notifications store. Holds every notification received over
 * the live hub for the current tab session, plus the derived unread count.
 *
 * // TODO: wire to backend — replace this session store with REST
 * // (GET /api/notifications, GET /api/notifications/unread-count,
 * // PUT /api/notifications/{id}/read, PUT /api/notifications/read-all)
 * // once the backend ships a persisted notifications feature. At that
 * // point `notificationReceived` should become a cache-invalidation signal
 * // (or an optimistic prepend) rather than the sole source of truth.
 */

import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { storage, StorageKeys } from "@shared/lib/storage";
import type { NotificationItem, NotificationsConnectionStatus } from "../types";

interface NotificationsState {
  status: NotificationsConnectionStatus;
  items: NotificationItem[];
  unreadCount: number;
  /** Sound mute preference — persisted via @shared/lib/storage, see `setMuted`. */
  muted: boolean;
  /** Bell list is open — the toast host stays quiet meanwhile (same items). */
  panelOpen: boolean;
}

/** Session list cap — oldest entries fall off. */
const MAX_ITEMS = 100;
const DUPLICATE_WINDOW_MS = 60_000;

const initialState: NotificationsState = {
  status: "idle",
  items: [],
  unreadCount: 0,
  muted: storage.get<boolean>(StorageKeys.notificationsMuted) ?? false,
  panelOpen: false,
};

const notificationsSlice = createSlice({
  name: "notifications",
  initialState,
  reducers: {
    setStatus(state, action: PayloadAction<NotificationsConnectionStatus>) {
      state.status = action.payload;
    },
    /**
     * Prepends a newly received notification and increments the unread count.
     * A second delivery of the same fact (same `dedupeKey`) within
     * DUPLICATE_WINDOW_MS is dropped — e.g. a re-sent event after a reconnect.
     */
    notificationReceived(state, action: PayloadAction<NotificationItem>) {
      const incoming = action.payload;
      const receivedAt = Date.parse(incoming.sentAt);
      const duplicate = state.items.some(
        (n) =>
          n.dedupeKey === incoming.dedupeKey &&
          Math.abs(receivedAt - Date.parse(n.sentAt)) < DUPLICATE_WINDOW_MS,
      );
      if (duplicate) return;
      state.items.unshift(incoming);
      if (state.items.length > MAX_ITEMS) state.items.length = MAX_ITEMS;
      state.unreadCount = state.items.filter((n) => !n.isRead).length;
    },
    markRead(state, action: PayloadAction<string>) {
      const item = state.items.find((n) => n.id === action.payload);
      if (item && !item.isRead) {
        item.isRead = true;
        state.unreadCount = Math.max(0, state.unreadCount - 1);
      }
    },
    markAllRead(state) {
      state.items.forEach((n) => {
        n.isRead = true;
      });
      state.unreadCount = 0;
    },
    clearAll(state) {
      state.items = [];
      state.unreadCount = 0;
    },
    setPanelOpen(state, action: PayloadAction<boolean>) {
      state.panelOpen = action.payload;
    },
    /** Also persists to storage so the preference survives a reload — see @shared/lib/storage. */
    setMuted(state, action: PayloadAction<boolean>) {
      state.muted = action.payload;
      storage.set(StorageKeys.notificationsMuted, action.payload);
    },
  },
});

export const {
  setStatus,
  notificationReceived,
  markRead,
  markAllRead,
  clearAll,
  setMuted,
  setPanelOpen,
} = notificationsSlice.actions;

/** Slice of RootState holding this reducer, kept local to avoid importing @app/store here. */
interface NotificationsRootState {
  notifications: NotificationsState;
}

const selectNotificationsSlice = (state: NotificationsRootState): NotificationsState =>
  state.notifications;

export const selectNotificationStatus = (
  state: NotificationsRootState,
): NotificationsConnectionStatus => selectNotificationsSlice(state).status;

export const selectNotificationItems = (state: NotificationsRootState): NotificationItem[] =>
  selectNotificationsSlice(state).items;

export const selectUnreadCount = (state: NotificationsRootState): number =>
  selectNotificationsSlice(state).unreadCount;

export const selectPanelOpen = (state: NotificationsRootState): boolean =>
  selectNotificationsSlice(state).panelOpen;

export const selectMuted = (state: NotificationsRootState): boolean =>
  selectNotificationsSlice(state).muted;

export default notificationsSlice.reducer;
