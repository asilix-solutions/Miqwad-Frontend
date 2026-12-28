/**
 * Sections of the general admin workspace, in sidebar order. The sidebar and
 * the dashboard's quick access both read this list, so a new section shows up
 * in both. Visibility and permissions stay with `featureCapabilities`.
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
  Store,
  ListTree,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AdminRoute } from "./featureCapabilities";

export interface AdminNavItem {
  key: AdminRoute;
  labelPath: string;
  path: string;
  icon: LucideIcon;
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    key: "dashboard",
    labelPath: "adminNav.dashboard",
    path: "/admin/dashboard",
    icon: LayoutDashboard,
  },
  {
    key: "providers",
    labelPath: "adminNav.providers",
    path: "/admin/providers",
    icon: ClipboardCheck,
  },
  { key: "users", labelPath: "adminNav.users", path: "/admin/users", icon: Users },
  { key: "addresses", labelPath: "adminNav.addresses", path: "/admin/addresses", icon: MapPin },
  { key: "orders", labelPath: "adminNav.orders", path: "/admin/orders", icon: ShoppingCart },
  { key: "coupons", labelPath: "coupons.title", path: "/admin/coupons", icon: TicketPercent },
  { key: "invoices", labelPath: "adminNav.invoices", path: "/admin/invoices", icon: ReceiptText },
  { key: "reference", labelPath: "adminNav.reference", path: "/admin/reference", icon: FolderTree },
  { key: "taxonomy", labelPath: "adminNav.taxonomy", path: "/admin/taxonomy", icon: Layers },
  { key: "names", labelPath: "serviceNames.title", path: "/admin/names", icon: ListTree },
  {
    key: "dealer-products",
    labelPath: "dealerProducts.title",
    path: "/admin/dealer-products",
    icon: Store,
  },
  {
    key: "attachments",
    labelPath: "adminNav.attachments",
    path: "/admin/attachments",
    icon: Paperclip,
  },

  {
    key: "subscriptions",
    labelPath: "adminNav.subscriptions",
    path: "/admin/subscriptions",
    icon: CreditCard,
  },
  {
    key: "transactions",
    labelPath: "transactions.title",
    path: "/admin/transactions",
    icon: Wallet,
  },
  {
    key: "inventory",
    labelPath: "adminNav.warehouse",
    path: "/admin/inventory",
    icon: Package,
  },
  { key: "revenues", labelPath: "adminNav.revenues", path: "/admin/revenues", icon: TrendingUp },

  {
    key: "notifications",
    labelPath: "adminNav.notifications",
    path: "/admin/notifications",
    icon: Bell,
  },
  { key: "ads", labelPath: "adminNav.ads", path: "/admin/ads", icon: Megaphone },
  {
    key: "complaints",
    labelPath: "adminNav.complaints",
    path: "/admin/complaints",
    icon: MessageSquareWarning,
  },
  { key: "audit", labelPath: "adminNav.audit", path: "/admin/audit", icon: ScrollText },
  { key: "settings", labelPath: "adminNav.settings", path: "/admin/settings", icon: Settings },
];
