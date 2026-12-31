/**
 * @file NotificationToastHost.tsx
 *
 * Fixed top-right toast host for live notification pop-ups + chime, on top
 * of the app's global bottom-start ToastProvider (@shared/components/ui/toast)
 * which only handles success/error/info copy, has no click-through action,
 * and is not positioned for this. Built directly on @radix-ui/react-toast
 * (already a dependency) rather than adding a new one.
 *
 * Placed under the top bar on the inline-end side — the same side as the
 * bell in every dashboard (left in Arabic, right in English) — so toasts
 * never cover the sidebar navigation and read as coming from the bell.
 *
 * Clicking a toast opens the related screen (e.g. the tow order workspace)
 * and marks it read; without a deep link it opens `viewAllHref` if given.
 *
 * Presentation only — subscribes to @modules/notifications' Redux slice for
 * data and plays the chime via its lib/notificationSound; does not own the
 * hub connection (see @modules/notifications/hooks/useNotificationsHub).
 */
import * as ToastPrimitive from "@radix-ui/react-toast";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@app/store";
import { NotificationIcon } from "@modules/notifications/components/NotificationIcon";
import { playNotificationSound } from "@modules/notifications/lib/notificationSound";
import { notificationText } from "@modules/notifications/lib/notificationText";
import {
  markRead,
  selectMuted,
  selectPanelOpen,
  selectNotificationItems,
} from "@modules/notifications/store/notificationsSlice";
import type { NotificationItem } from "@modules/notifications/types";

export interface NotificationToastHostProps {
  /** Fallback route when a notification has no deep link (role's notifications page). */
  viewAllHref?: string;
}

export function NotificationToastHost({ viewAllHref }: NotificationToastHostProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const items = useAppSelector(selectNotificationItems);
  const muted = useAppSelector(selectMuted);
  const panelOpen = useAppSelector(selectPanelOpen);
  const [visible, setVisible] = useState<NotificationItem[]>([]);
  const latest = items[0];

  // Queue a toast per newly arrived notification, adjusting state during
  // render (React's "store info from previous renders" pattern). Seeded with
  // the current newest id so remounting the shell never re-announces items.
  const [lastSeenId, setLastSeenId] = useState(latest?.id ?? null);
  if (latest && latest.id !== lastSeenId) {
    setLastSeenId(latest.id);
    // With the bell list open the new item is already in view.
    // At most 3 toasts on screen; the bell keeps the full list.
    if (!panelOpen) setVisible((prev) => [...prev, latest].slice(-3));
  }

  // Opening the bell shows the same items — clear the toasts.
  const [wasPanelOpen, setWasPanelOpen] = useState(panelOpen);
  if (panelOpen !== wasPanelOpen) {
    setWasPanelOpen(panelOpen);
    if (panelOpen) setVisible([]);
  }

  // Chime once per new notification (side effect only, no state).
  const chimedIdRef = useRef(latest?.id ?? null);
  useEffect(() => {
    if (!latest || latest.id === chimedIdRef.current) return;
    chimedIdRef.current = latest.id;
    playNotificationSound(muted);
    // `muted` deliberately excluded: chime on a new item, not on mute toggle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest]);

  const dismiss = (id: string) => setVisible((prev) => prev.filter((n) => n.id !== id));

  return (
    <ToastPrimitive.Provider swipeDirection="right" duration={6000}>
      {visible.map((item) => {
        const { title, body } = notificationText(item, t);
        const target = item.href ?? viewAllHref;
        return (
          <ToastPrimitive.Root
            key={item.id}
            onOpenChange={(open) => {
              if (!open) dismiss(item.id);
            }}
            className="data-[state=open]:animate-in data-[state=open]:slide-in-from-top-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-80 flex w-[340px] max-w-full items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-3,0_8px_24px_rgba(0,0,0,0.12))]"
          >
            <NotificationIcon item={item} />
            <button
              type="button"
              disabled={!target}
              onClick={() => {
                dispatch(markRead(item.id));
                if (target) navigate(target);
                dismiss(item.id);
              }}
              className="min-w-0 flex-1 text-start disabled:cursor-default"
            >
              <ToastPrimitive.Title className="truncate text-sm font-semibold text-[var(--color-ink-body)]">
                {title}
              </ToastPrimitive.Title>
              <ToastPrimitive.Description className="mt-0.5 line-clamp-6 text-xs break-words whitespace-pre-line text-[var(--color-muted)]">
                {body}
              </ToastPrimitive.Description>
            </button>
            <ToastPrimitive.Close
              aria-label={t("common.close")}
              className="shrink-0 text-[var(--color-muted)] hover:text-[var(--color-ink-body)]"
            >
              <X className="h-4 w-4" />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        );
      })}
      <ToastPrimitive.Viewport
        style={{
          position: "fixed",
          insetBlockStart: "76px",
          insetInlineEnd: "1rem",
          zIndex: 100,
          display: "flex",
          flexDirection: "column",
          gap: "0.5rem",
          width: 360,
          maxWidth: "calc(100vw - 2rem)",
          outline: "none",
          listStyle: "none",
        }}
      />
    </ToastPrimitive.Provider>
  );
}
