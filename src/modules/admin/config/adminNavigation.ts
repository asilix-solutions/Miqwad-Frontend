/**
 * Sections of the general admin workspace, in sidebar order. The dashboard is
 * pinned above the groups. A new section goes into the group it belongs to;
 * visibility and permissions stay with `featureCapabilities`.
 */
import {
  LayoutDashboard,
  ClipboardCheck,
  Users,
  ScrollText,
  Settings,
  FolderTree,
  Layers,
  Paperclip,
  CreditCard,
  Bell,
  Megaphone,
  MessageSquareWarning,
  TrendingUp,
  MapPin,
  ShoppingCart,
  ReceiptText,
  TicketPercent,
  Wallet,
  Package,
  ListTree,
  ClipboardList,
  Contact,
  Boxes,
  Landmark,
  Target,
  SlidersHorizontal,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AdminRoute } from "./featureCapabilities";

export interface AdminNavItem {
  key: AdminRoute;
  labelPath: string;
  path: string;
  icon: LucideIcon;
}

export type AdminNavGroupId =
  | "operations"
  | "accounts"
  | "catalog"
  | "finance"
  | "marketing"
  | "system";

export interface AdminNavGroup {
  id: AdminNavGroupId;
  /** Stands for the group when the sidebar is collapsed. */
  icon: LucideIcon;
  items: readonly AdminNavItem[];
}

export const ADMIN_DASHBOARD_ITEM: AdminNavItem = {
  key: "dashboard",
  labelPath: "adminNav.dashboard",
  path: "/admin/dashboard",
  icon: LayoutDashboard,
};

export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    id: "operations",
    icon: ClipboardList,
    items: [
      { key: "orders", labelPath: "adminNav.orders", path: "/admin/orders", icon: ShoppingCart },
      {
        key: "providers",
        labelPath: "adminNav.providers",
        path: "/admin/providers",
        icon: ClipboardCheck,
      },
      {
        key: "complaints",
        labelPath: "adminNav.complaints",
        path: "/admin/complaints",
        icon: MessageSquareWarning,
      },
    ],
  },
  {
    id: "accounts",
    icon: Contact,
    items: [
      { key: "users", labelPath: "adminNav.users", path: "/admin/users", icon: Users },
      {
        key: "transactions",
        labelPath: "transactions.title",
        path: "/admin/transactions",
        icon: Wallet,
      },
      { key: "addresses", labelPath: "adminNav.addresses", path: "/admin/addresses", icon: MapPin },
    ],
  },
  {
    id: "catalog",
    icon: Boxes,
    items: [
      { key: "names", labelPath: "serviceNames.title", path: "/admin/names", icon: ListTree },
      { key: "taxonomy", labelPath: "adminNav.taxonomy", path: "/admin/taxonomy", icon: Layers },
      {
        key: "reference",
        labelPath: "adminNav.reference",
        path: "/admin/reference",
        icon: FolderTree,
      },
      {
        key: "inventory",
        labelPath: "adminNav.warehouse",
        path: "/admin/inventory",
        icon: Package,
      },
    ],
  },
  {
    id: "finance",
    icon: Landmark,
    items: [
      {
        key: "invoices",
        labelPath: "adminNav.invoices",
        path: "/admin/invoices",
        icon: ReceiptText,
      },
      {
        key: "revenues",
        labelPath: "adminNav.revenues",
        path: "/admin/revenues",
        icon: TrendingUp,
      },
      {
        key: "subscriptions",
        labelPath: "adminNav.subscriptions",
        path: "/admin/subscriptions",
        icon: CreditCard,
      },
    ],
  },
  {
    id: "marketing",
    icon: Target,
    items: [
      { key: "coupons", labelPath: "coupons.title", path: "/admin/coupons", icon: TicketPercent },
      { key: "ads", labelPath: "adminNav.ads", path: "/admin/ads", icon: Megaphone },
      {
        key: "notifications",
        labelPath: "adminNav.notifications",
        path: "/admin/notifications",
        icon: Bell,
      },
    ],
  },
  {
    id: "system",
    icon: SlidersHorizontal,
    items: [
      {
        key: "attachments",
        labelPath: "adminNav.attachments",
        path: "/admin/attachments",
        icon: Paperclip,
      },
      { key: "audit", labelPath: "adminNav.audit", path: "/admin/audit", icon: ScrollText },
      { key: "settings", labelPath: "adminNav.settings", path: "/admin/settings", icon: Settings },
    ],
  },
];

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  ADMIN_DASHBOARD_ITEM,
  ...ADMIN_NAV_GROUPS.flatMap((group) => group.items),
];

/** Same match as `NavLink`: the section itself or a page under it. */
export function isAdminNavItemActive(item: AdminNavItem, pathname: string): boolean {
  const current = pathname.toLowerCase();
  return current === item.path || current.startsWith(`${item.path}/`);
}
