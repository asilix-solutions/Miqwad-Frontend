/**
 * @file NotificationBell.tsx
 *
 * Bell + unread badge + dropdown of recent notifications, used in every
 * dashboard top bar (admin, dealer, workshop, scrap). Presentation only —
 * receive logic (hub connection, session store) lives in @modules/notifications.
 *
 * Motion (owner ask 2026-12-17): one ring when a notification arrives, then a
 * calm periodic ring + badge halo while anything is unread; off under
 * prefers-reduced-motion (see @modules/notifications/notifications.css).
 */
import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, CheckCheck, WifiOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "@app/store";
import { NotificationIcon } from "@modules/notifications/components/NotificationIcon";
import { notificationText } from "@modules/notifications/lib/notificationText";
import {
  markAllRead,
  markRead,
  selectMuted,
  selectNotificationItems,
  selectNotificationStatus,
  selectUnreadCount,
  setMuted,
  setPanelOpen,
} from "@modules/notifications/store/notificationsSlice";
import type { NotificationItem } from "@modules/notifications/types";
import "@modules/notifications/notifications.css";
import { formatRelativeTime } from "@shared/lib/formatRelativeTime";
import { cn } from "@shared/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface NotificationBellProps {
  /** Route to the dashboard's full notifications page; omit when there is none. */
  viewAllHref?: string;
}

function NotificationRow({ item }: { item: NotificationItem }) {
  const { t, i18n } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { title, body } = notificationText(item, t);

  return (
    <DropdownMenuItem
      onSelect={() => {
        dispatch(markRead(item.id));
        if (item.href) navigate(item.href);
      }}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 rounded-[var(--radius-sm,8px)] p-3 text-start",
        !item.isRead && "bg-[var(--color-brand-orange)]/5",
      )}
    >
      <NotificationIcon item={item} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              "truncate text-sm text-[var(--color-ink-body)]",
              item.isRead ? "font-medium" : "font-semibold",
            )}
          >
            {title}
          </span>
          {!item.isRead && (
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-[var(--color-brand-orange)]"
              aria-hidden
            />
          )}
        </span>
        {/* Some server bodies hold one line per change (ServiceUpdated). */}
        <span className="mt-0.5 line-clamp-6 text-xs break-words whitespace-pre-line text-[var(--color-muted)]">
          {body}
        </span>
        <span className="mt-1 block text-[11px] text-[var(--color-muted)]">
          {formatRelativeTime(item.sentAt, i18n.language)}
        </span>
      </span>
    </DropdownMenuItem>
  );
}

export function NotificationBell({ viewAllHref }: NotificationBellProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const items = useAppSelector(selectNotificationItems);
  const unreadCount = useAppSelector(selectUnreadCount);
  const muted = useAppSelector(selectMuted);
  const status = useAppSelector(selectNotificationStatus);

  // Ring once per newly arrived notification (not on mount / reload of the list).
  const latestId = items[0]?.id;
  const lastRungRef = useRef(latestId);
  const [ringing, setRinging] = useState(false);
  useEffect(() => {
    if (!latestId || latestId === lastRungRef.current) return;
    lastRungRef.current = latestId;
    setRinging(true);
  }, [latestId]);

  const recent = items.slice(0, viewAllHref ? 8 : 30);
  const offline = status === "reconnecting" || status === "disconnected";
  const ring = ringing ? "arrival" : unreadCount > 0 ? "idle" : undefined;

  return (
    <DropdownMenu
      // Radix menus default to LTR; without this Arabic rows mis-order punctuation.
      dir={i18n.dir()}
      onOpenChange={(open) => dispatch(setPanelOpen(open))}
    >
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={
            unreadCount > 0
              ? t("notifications.bellLabelUnread", { count: unreadCount })
              : t("notifications.bellLabel")
          }
          className="relative flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink-body)]"
        >
          <Bell
            // Re-keyed per arrival so the ring animation restarts every time.
            key={ringing ? `ring-${latestId}` : "rest"}
            data-ring={ring}
            onAnimationEnd={() => setRinging(false)}
            className={cn(
              "notif-bell-icon h-5 w-5",
              unreadCount > 0 && "text-[var(--color-ink-body)]",
            )}
            aria-hidden
          />
          {unreadCount > 0 && (
            <span
              data-pulse="true"
              className="notif-bell-badge absolute end-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-brand-orange)] px-1 text-[10px] leading-none font-semibold text-white"
              aria-hidden
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[min(380px,calc(100vw-1.5rem))] border-[var(--color-divider)] p-0 shadow-[var(--shadow-3)] outline-none"
      >
        <div className="flex items-center justify-between border-b border-[var(--color-divider)] px-4 py-3">
          <span className="text-sm font-semibold text-[var(--color-ink-body)]">
            {t("notifications.title")}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => dispatch(setMuted(!muted))}
              aria-label={muted ? t("notifications.unmute") : t("notifications.mute")}
              title={muted ? t("notifications.unmute") : t("notifications.mute")}
              className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm,8px)] text-[var(--color-muted)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink-body)]"
            >
              {muted ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => dispatch(markAllRead())}
                className="flex items-center gap-1 rounded-[var(--radius-sm,8px)] px-2 py-1 text-xs font-medium text-[var(--color-brand-orange)] hover:bg-[var(--color-surface-2)]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t("notifications.markAllRead")}
              </button>
            )}
          </div>
        </div>

        {offline && (
          <p
            role="status"
            className="flex items-center gap-2 border-b border-[var(--color-divider)] bg-amber-50 px-4 py-2 text-xs text-amber-800"
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {t("notifications.offline")}
          </p>
        )}

        {recent.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <Bell className="h-8 w-8 text-[var(--color-muted)]" aria-hidden />
            <p className="text-sm text-[var(--color-muted)]">{t("notifications.emptyTitle")}</p>
          </div>
        ) : (
          <div className="flex max-h-[380px] flex-col gap-1 overflow-y-auto p-2">
            {recent.map((item) => (
              <NotificationRow key={item.id} item={item} />
            ))}
          </div>
        )}

        {viewAllHref && (
          <button
            type="button"
            onClick={() => navigate(viewAllHref)}
            className="block w-full border-t border-[var(--color-divider)] px-4 py-2.5 text-center text-sm font-medium text-[var(--color-brand-orange)] hover:bg-[var(--color-surface-2)]"
          >
            {t("notifications.viewAll")}
          </button>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
