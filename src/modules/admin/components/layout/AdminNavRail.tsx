/** Collapsed desktop menu: one labelled icon per group, whose sections open in a menu beside it. */
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@shared/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ADMIN_DASHBOARD_ITEM,
  isAdminNavItemActive,
  type AdminNavGroup,
} from "../../config/adminNavigation";
import type { AdminNavProps } from "./AdminGeneralNav";
import { NavWaitingCount } from "./NavWaitingCount";

const railLinkClass = (isActive: boolean) =>
  cn(
    "admin-rail-link admin-context-link relative cursor-pointer rounded-[var(--radius-md)]",
    isActive
      ? "bg-[var(--color-brand-orange)] text-white"
      : "text-[var(--color-ink-body)] hover:bg-[var(--color-surface-2)] data-[state=open]:bg-[var(--color-surface-2)]",
  );

export function AdminNavRail({ groups, activeGroupId }: AdminNavProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const isDashboard = isAdminNavItemActive(ADMIN_DASHBOARD_ITEM, pathname);
  return (
    <nav aria-label={t("admin.workspaces.general")} className="flex flex-col gap-1">
      <Link
        to={ADMIN_DASHBOARD_ITEM.path}
        aria-current={isDashboard ? "page" : undefined}
        className={railLinkClass(isDashboard)}
      >
        <ADMIN_DASHBOARD_ITEM.icon size={20} aria-hidden="true" />
        <span>{t(ADMIN_DASHBOARD_ITEM.labelPath)}</span>
      </Link>
      {groups.map((group) => (
        <RailGroup key={group.id} group={group} isActive={group.id === activeGroupId} />
      ))}
    </nav>
  );
}

function RailGroup({ group, isActive }: { group: AdminNavGroup; isActive: boolean }) {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const dir = i18n.dir();
  const label = t(`admin.sidebar.groups.${group.id}`);
  return (
    <DropdownMenu modal={false} dir={dir}>
      <DropdownMenuTrigger className={railLinkClass(isActive)}>
        <group.icon size={20} aria-hidden="true" />
        <span>
          {label}
          {isActive && <span className="sr-only"> ({t("admin.sidebar.currentSection")})</span>}
        </span>
        {group.items.map((item) => (
          <NavWaitingCount key={item.key} item={item} className="absolute end-1 top-1" />
        ))}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={dir === "rtl" ? "left" : "right"}
        align="start"
        sideOffset={12}
        className="min-w-56 border-[var(--color-divider)]"
      >
        <DropdownMenuLabel className="text-xs text-[var(--color-muted)]">{label}</DropdownMenuLabel>
        {group.items.map((item) => {
          const isCurrent = isAdminNavItemActive(item, pathname);
          return (
            <DropdownMenuItem key={item.key} asChild>
              <Link
                to={item.path}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "min-h-11 cursor-pointer gap-3 px-3 font-medium",
                  isCurrent &&
                    "bg-[var(--color-brand-orange)] text-white focus:bg-[var(--color-brand-orange-hover)] focus:text-white",
                )}
              >
                <item.icon className="size-5 text-current" aria-hidden="true" />
                <span className="min-w-0 flex-1">{t(item.labelPath)}</span>
                <NavWaitingCount item={item} />
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
