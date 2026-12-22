/**
 * React bridge between the SignalR notifications hub transport and the app:
 *  - decides per dashboard (`audience`) what each event means
 *    (../lib/notificationEvents.ts),
 *  - stores notifiable events in the session Redux slice (bell / toast / page),
 *  - refreshes the affected TanStack Query caches, coalesced into one pass,
 *  - refetches everything the dashboard shows after a re-connection, since
 *    events sent while disconnected are lost (reference §1.1),
 *  - keeps the hub's `lang` in step with the UI language so server-built
 *    `title`/`body` match what the user reads (reference §1.3),
 *  - hides NewChatMessage while the conversations page is open (§2.10),
 *  - signs the user out on AccountDeactivated and shows the admin's note
 *    (§2.13) through the sanctioned useLogout() path.
 *
 * Mounted once by each dashboard shell (AdminLayout, ScrapLayout, …). The hub
 * is an app-level singleton torn down only on logout (useLogout.ts); this hook
 * only (un)subscribes its own listeners. `status` is informational only.
 */
import { useEffect, useRef } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAppDispatch, useAppSelector } from "@app/store";
import { useLogout } from "@modules/auth/hooks/useLogout";
import { useToast } from "@shared/components/ui/toastContext";
import { notificationsHubManager } from "../api/notificationsHub";
import { decideNotification } from "../lib/notificationEvents";
import { keysAfterReconnect, keysForEvent } from "../lib/notificationRefresh";
import { notificationText } from "../lib/notificationText";
import {
  notificationReceived,
  selectNotificationStatus,
  setStatus,
} from "../store/notificationsSlice";
import type {
  LiveNotificationAudience,
  NotificationItem,
  NotificationsConnectionStatus,
} from "../types";

interface UseNotificationsHubResult {
  status: NotificationsConnectionStatus;
}

/** Bursts (e.g. arrive + loaded seconds apart) refetch once. */
const REFRESH_DEBOUNCE_MS = 400;

// Module-level counter (not component-scoped) — see chat's useChatHub.ts for
// the full rationale: prevents a late resolution from an earlier mount
// (StrictMode double-mount, fast remount) from overwriting a later mount's
// dispatch.
let connectGeneration = 0;

export function useNotificationsHub(audience: LiveNotificationAudience): UseNotificationsHubResult {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const status = useAppSelector(selectNotificationStatus);
  const { i18n, t } = useTranslation();
  const hubLanguage = i18n.language?.startsWith("en") ? "en" : "ar";
  const { logout } = useLogout();
  const toast = useToast();

  // Latest sign-out helpers without re-subscribing the hub listeners.
  const signOutRef = useRef<(item: NotificationItem) => void>(() => undefined);
  useEffect(() => {
    signOutRef.current = (item) => {
      const { title, body } = notificationText(item, t);
      // App-level toast: it survives the redirect to /login, the bell does not.
      toast.error(title, body);
      void logout();
    };
  }, [logout, toast, t]);

  // Declared before the connect effect so the very first start already uses
  // the right `lang`; later switches restart the live connection.
  useEffect(() => {
    void notificationsHubManager.setLanguage(hubLanguage);
  }, [hubLanguage]);

  useEffect(() => {
    const generation = ++connectGeneration;
    const pending = new Map<string, QueryKey>();
    let flushTimer: ReturnType<typeof setTimeout> | null = null;

    const flush = () => {
      flushTimer = null;
      const keys = [...pending.values()];
      pending.clear();
      for (const queryKey of keys) {
        void queryClient.invalidateQueries({ queryKey });
      }
    };
    const refresh = (keys: QueryKey[]) => {
      if (keys.length === 0) return;
      for (const key of keys) pending.set(JSON.stringify(key), key);
      if (!flushTimer) flushTimer = setTimeout(flush, REFRESH_DEBOUNCE_MS);
    };

    const unsubscribeEvent = notificationsHubManager.onEvent((event, payload) => {
      const decision = decideNotification(audience, event, payload);
      if (decision.action === "ignore") return;
      if (decision.action === "refresh") {
        refresh(keysForEvent(decision.scope, decision.orderId));
        return;
      }
      const { item } = decision;
      if (decision.signOut) {
        signOutRef.current({ ...item, id: "", sentAt: "", isRead: false });
        return;
      }
      // The chat screen already shows the message live (§2.10).
      if (
        item.kind === "chatMessage" &&
        item.href &&
        window.location.pathname.startsWith(item.href)
      ) {
        return;
      }
      dispatch(
        notificationReceived({
          ...item,
          id: crypto.randomUUID(),
          sentAt: new Date().toISOString(),
          isRead: false,
        }),
      );
      refresh(keysForEvent(decision.scope, item.orderId, item.kind));
    });
    const unsubscribeReconnecting = notificationsHubManager.onReconnecting(() =>
      dispatch(setStatus("reconnecting")),
    );
    const unsubscribeReconnected = notificationsHubManager.onReconnected(() => {
      dispatch(setStatus("connected"));
      refresh(keysAfterReconnect(audience));
    });
    const unsubscribeClosed = notificationsHubManager.onClosed(() =>
      dispatch(setStatus("disconnected")),
    );

    dispatch(setStatus("connecting"));
    notificationsHubManager
      .connect()
      .then(() => {
        if (generation === connectGeneration && notificationsHubManager.isConnected()) {
          dispatch(setStatus("connected"));
        }
      })
      .catch(() => {
        // The manager keeps retrying in the background (see notificationsHub.ts).
        if (generation === connectGeneration) dispatch(setStatus("disconnected"));
      });

    return () => {
      if (flushTimer) clearTimeout(flushTimer);
      unsubscribeEvent();
      unsubscribeReconnecting();
      unsubscribeReconnected();
      unsubscribeClosed();
    };
  }, [audience, dispatch, queryClient]);

  return { status };
}
