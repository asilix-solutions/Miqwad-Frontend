/**
 * @file QuickActions.tsx
 * @description Shortcuts to the sections used every day. The sidebar holds the
 * full list; a section shows here only when it is available and permitted.
 */
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Truck } from "lucide-react";
import { usePermissions } from "@shared/auth/usePermissions";
import { ADMIN_NAV_ITEMS, type AdminNavItem } from "../../config/adminNavigation";
import {
  getAdminRoute,
  isAdminFeatureAvailable,
  type AdminRoute,
} from "../../config/featureCapabilities";

/** Has its own workspace, so it is not in the general sidebar. */
const TOW_TRUCK: AdminNavItem = {
  key: "tow-truck",
  labelPath: "admin.workspaces.tow",
  path: "/admin/tow-truck",
  icon: Truck,
};

const SHORTCUTS: readonly AdminRoute[] = [
  "orders",
  "tow-truck",
  "transactions",
  "users",
  "invoices",
  "inventory",
];

const SECTIONS = SHORTCUTS.flatMap(
  (key) => [...ADMIN_NAV_ITEMS, TOW_TRUCK].find((item) => item.key === key) ?? [],
);

export function QuickActions() {
  const { t } = useTranslation();
  const { can } = usePermissions();
  // Stricter than the sidebar: "coming soon" sections are left out.
  const sections = SECTIONS.filter((section) => {
    const route = getAdminRoute(section.path);
    return (
      route &&
      isAdminFeatureAvailable(route.feature) &&
      (!route.permission || can(route.permission))
    );
  });
  if (sections.length === 0) return null;

  return (
    <nav aria-label={t("superAdmin.dashboard.quickActions.title")} className="flex flex-col gap-3">
      <h2 className="text-base font-[var(--font-main)] font-semibold text-[var(--color-ink-body)]">
        {t("superAdmin.dashboard.quickActions.title")}
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
        {sections.map((section) => (
          <li key={section.key}>
            <Link
              to={section.path}
              className="group flex h-full min-h-14 items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-3 shadow-[var(--shadow-1)] transition-shadow duration-200 outline-none hover:shadow-[var(--shadow-2)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40"
            >
              <span
                aria-hidden
                className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[color-mix(in_srgb,var(--color-brand-blue)_8%,transparent)] text-[var(--color-brand-blue)] transition-colors group-hover:bg-[var(--color-brand-orange)] group-hover:text-white"
              >
                <section.icon size={18} />
              </span>
              <span className="min-w-0 text-sm font-semibold text-[var(--color-ink-body)]">
                {t(section.labelPath)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
