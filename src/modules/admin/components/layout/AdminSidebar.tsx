/**
 * @file AdminSidebar.tsx
 * @description Super Admin Dashboard sidebar component. Includes navigation links and brand mark.
 */

import { useTranslation } from "react-i18next";
import { NavLink, useLocation } from "react-router-dom";
import { cn } from "@shared/lib/utils";

import { getAdminRoute, isAdminRouteVisible } from "../../config/featureCapabilities";
import { ADMIN_NAV_ITEMS } from "../../config/adminNavigation";
import { TowTruckOperationsNav } from "@modules/tow-truck/components/TowTruckOperationsNav";
import { resolveTowTruckWorkspace } from "@modules/tow-truck/lib/towTruckWorkspace";
import {
  isTowTruckPath,
  isTowTruckQueuePath,
  queueNavigationSearch,
} from "../../config/workspaceNavigation";
import { usePermissions } from "@shared/auth/usePermissions";
import { MiqwadLogo } from "@shared/components/brand/MiqwadLogo";

export function AdminSidebar({
  mobile = false,
  onNavigate,
}: {
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { can } = usePermissions();
  const location = useLocation();
  const isTowTruckActive = isTowTruckPath(location.pathname);

  const towRoute = getAdminRoute("/admin/tow-truck");
  const canViewTow =
    !!towRoute &&
    isAdminRouteVisible(towRoute) &&
    (!towRoute.permission || can(towRoute.permission));
  const queueSearch = queueNavigationSearch(location.pathname, location.search, location.state);

  const visibleItems = ADMIN_NAV_ITEMS.filter((item) => {
    const route = getAdminRoute(item.path);
    return route && isAdminRouteVisible(route) && (!route.permission || can(route.permission));
  });

  return (
    <aside
      className={cn(
        mobile
          ? "flex h-full min-h-0 w-full flex-col"
          : "fixed inset-y-0 start-0 z-20 hidden w-[260px] flex-col lg:flex",
        "border-e border-[var(--color-divider)] bg-[var(--color-surface)]",
      )}
    >
      {/* Brand Area */}
      <div className="flex h-16 items-center border-b border-[var(--color-divider)] px-6">
        <MiqwadLogo />
      </div>

      {/* Only one contextual navigation is exposed by the active desktop/Sheet surface. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
        <p className="mb-3 px-3 text-xs font-semibold text-[var(--color-ink-muted)]">
          {t(isTowTruckActive ? "admin.workspaces.tow" : "admin.workspaces.general")}
        </p>
        {isTowTruckActive ? (
          canViewTow && (
            <TowTruckOperationsNav
              activeWorkspace={
                isTowTruckQueuePath(location.pathname)
                  ? resolveTowTruckWorkspace(location.pathname)
                  : undefined
              }
              queueSearch={queueSearch}
              onNavigate={onNavigate}
            />
          )
        ) : (
          <nav aria-label={t("admin.workspaces.general")} className="flex flex-col gap-1">
            {visibleItems.map((item) => (
              <NavLink
                key={item.key}
                to={item.path}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    "admin-context-link flex min-h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-sm font-medium",
                    isActive
                      ? "bg-[var(--color-brand-orange)] text-white"
                      : "text-[var(--color-ink-body)] hover:bg-[var(--color-surface-2)]",
                  )
                }
              >
                <item.icon size={20} className="shrink-0" aria-hidden="true" />
                <span>{t(item.labelPath)}</span>
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </aside>
  );
}
