/**
 * Small tone-coloured icon for a notification row / toast. Colour is never
 * the only signal: the title text always states what happened.
 */
import {
  Bell,
  CircleCheck,
  CircleX,
  PackagePlus,
  Truck,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@shared/lib/utils";
import type { NotificationItem, NotificationKind, NotificationTone } from "../types";

const TONE_CLASS: Record<NotificationTone, string> = {
  info: "bg-brand-blue/10 text-brand-blue",
  success: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-700",
  danger: "bg-red-50 text-red-600",
};

const KIND_ICON: Partial<Record<NotificationKind, LucideIcon>> = {
  towNewOrder: Truck,
  towPaid: Wallet,
  towAccepted: Truck,
  towArrivedPickup: Truck,
  towLoaded: Truck,
  towConfirmationRequested: Truck,
  towCompleted: CircleCheck,
  towTripCancelledByDriver: TriangleAlert,
  towTripCancelledByAdmin: TriangleAlert,
  towDriverLeft: TriangleAlert,
  towOrderCancelled: CircleX,
  salvageNewOrder: PackagePlus,
};

interface NotificationIconProps {
  item: Pick<NotificationItem, "kind" | "tone">;
  size?: "sm" | "md";
}

export function NotificationIcon({ item, size = "sm" }: NotificationIconProps) {
  const Icon = KIND_ICON[item.kind] ?? Bell;
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full",
        size === "sm" ? "h-8 w-8" : "h-10 w-10",
        TONE_CLASS[item.tone],
      )}
    >
      <Icon className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} />
    </span>
  );
}
