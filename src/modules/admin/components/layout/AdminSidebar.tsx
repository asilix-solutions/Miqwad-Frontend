/**
 * @file AdminSidebar.tsx
 * @description Admin sidebar: brand mark, the navigation of the active workspace and,
 * on desktop, the button that collapses the menu to labelled icons.
 */

import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@shared/lib/utils";

import { getAdminRoute, isAdminRouteVisible } from "../../config/featureCapabilities";
import {
  ADMIN_NAV_GROUPS,
  isAdminNavItemActive,
  type AdminNavItem,
} from "../../config/adminNavigation";
import { toggleSidebarWidth, useSidebarPreferences } from "../../hooks/useSidebarPreferences";
import { AdminGeneralNav } from "./AdminGeneralNav";
import { AdminNavRail } from "./AdminNavRail";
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
  // The mobile sheet always shows the full menu.
  const isCompact = useSidebarPreferences().isCompact && !mobile;
  const isTowTruckActive = isTowTruckPath(location.pathname);

  const towRoute = getAdminRoute("/admin/tow-truck");
  const canViewTow =
    !!towRoute &&
    isAdminRouteVisible(towRoute) &&
    (!towRoute.permission || can(towRoute.permission));
  const queueSearch = queueNavigationSearch(location.pathname, location.search, location.state);

  const isVisible = (item: AdminNavItem) => {
    const route = getAdminRoute(item.path);
    return !!route && isAdminRouteVisible(route) && (!route.permission || can(route.permission));
  };
  const groups = ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(isVisible),
  })).filter((group) => group.items.length > 0);
  const activeGroupId = groups.find((group) =>
    group.items.some((item) => isAdminNavItemActive(item, location.pathname)),
  )?.id;

  const toggleLabel = t(isCompact ? "admin.sidebar.expand" : "admin.sidebar.collapse");
  const ToggleIcon = isCompact ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      data-compact={isCompact || undefined}
      className={cn(
        mobile
          ? "flex h-full min-h-0 w-full flex-col"
          : "fixed inset-y-0 start-0 z-20 hidden flex-col lg:flex",
        !mobile && (isCompact ? "w-[88px]" : "w-[260px]"),
        "border-e border-[var(--color-divider)] bg-[var(--color-surface)]",
      )}
    >
      {/* Brand Area */}
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-[var(--color-divider)]",
          isCompact ? "justify-center" : "px-6",
        )}
      >
        {isCompact ? (
          <img src="/miqwad-mark.svg" alt={t("common.appName")} className="size-9" />
        ) : (
          <MiqwadLogo />
        )}
      </div>

      {/* Only one contextual navigation is exposed by the active desktop/Sheet surface. */}
      <div className={cn("min-h-0 flex-1 overflow-y-auto", isCompact ? "px-2 py-4" : "px-4 py-6")}>
        {isTowTruckActive && !isCompact && (
          <p className="mb-3 px-3 text-xs font-semibold text-[var(--color-ink-muted)]">
            {t("admin.workspaces.tow")}
          </p>
        )}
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
        ) : isCompact ? (
          <AdminNavRail groups={groups} activeGroupId={activeGroupId} />
        ) : (
          <AdminGeneralNav groups={groups} activeGroupId={activeGroupId} onNavigate={onNavigate} />
        )}
      </div>

      {!mobile && (
        <div className="shrink-0 border-t border-[var(--color-divider)] p-2">
          <button
            type="button"
            onClick={toggleSidebarWidth}
            aria-label={toggleLabel}
            title={isCompact ? toggleLabel : undefined}
            className={cn(
              "admin-context-link flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[var(--radius-md)] px-3 text-sm font-medium text-[var(--color-muted)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink-body)]",
              isCompact && "justify-center",
            )}
          >
            <ToggleIcon size={20} className="shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            {!isCompact && <span>{toggleLabel}</span>}
          </button>
        </div>
      )}
    </aside>
  );
}
