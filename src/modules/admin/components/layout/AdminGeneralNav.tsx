/** Full menu of the general admin workspace: the dashboard, then groups that open and close. */
import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { cn } from "@shared/lib/utils";
import {
  ADMIN_DASHBOARD_ITEM,
  type AdminNavGroup,
  type AdminNavGroupId,
  type AdminNavItem,
} from "../../config/adminNavigation";
import { setGroupOpen, useSidebarPreferences } from "../../hooks/useSidebarPreferences";
import { isGroupOpen } from "../../lib/sidebarPreferences";
import { NavWaitingCount } from "./NavWaitingCount";

export interface AdminNavProps {
  /** Groups with only the sections this user may see; never an empty group. */
  groups: readonly AdminNavGroup[];
  activeGroupId: AdminNavGroupId | undefined;
}

interface Props extends AdminNavProps {
  onNavigate?: () => void;
}

export function AdminGeneralNav({ groups, activeGroupId, onNavigate }: Props) {
  const { t } = useTranslation();
  const preferences = useSidebarPreferences();
  const navRef = useRef<HTMLElement>(null);
  const lastActive = useRef<AdminNavGroupId | null | undefined>(undefined);

  // Entering another group opens it, and nothing closes by itself, so rows never
  // move under the pointer. A reload keeps the current group closed if it was.
  useEffect(() => {
    const active = activeGroupId ?? null;
    if (lastActive.current === active) return;
    const isFirstRender = lastActive.current === undefined;
    lastActive.current = active;
    if (active && !(isFirstRender && active in preferences.groups)) setGroupOpen(active, true);
  }, [activeGroupId, preferences.groups]);

  // With many groups open the current section can start below the fold.
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <nav ref={navRef} aria-label={t("admin.workspaces.general")} className="flex flex-col gap-1">
      <SectionLink item={ADMIN_DASHBOARD_ITEM} onNavigate={onNavigate} />
      {groups.map((group) => (
        <NavGroup
          key={group.id}
          group={group}
          isOpen={isGroupOpen(preferences.groups, group.id, activeGroupId)}
          isActive={group.id === activeGroupId}
          onNavigate={onNavigate}
        />
      ))}
    </nav>
  );
}

interface NavGroupProps {
  group: AdminNavGroup;
  isOpen: boolean;
  isActive: boolean;
  onNavigate?: () => void;
}

function NavGroup({ group, isOpen, isActive, onNavigate }: NavGroupProps) {
  const { t } = useTranslation();
  const listId = useId();
  const holdsCurrent = isActive && !isOpen;
  return (
    <div>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setGroupOpen(group.id, !isOpen)}
        className={cn(
          "admin-context-link relative flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-[var(--radius-md)] px-3 text-start text-[13px] font-semibold transition-colors hover:bg-[var(--color-surface-2)]",
          holdsCurrent
            ? "bg-[var(--color-surface-2)] text-[var(--color-ink-body)]"
            : "text-[var(--color-muted)]",
        )}
      >
        {holdsCurrent && (
          <span
            aria-hidden
            className="absolute inset-y-2.5 start-0 w-1 rounded-full bg-[var(--color-brand-orange)]"
          />
        )}
        <span className="min-w-0 flex-1">
          {t(`admin.sidebar.groups.${group.id}`)}
          {holdsCurrent && <span className="sr-only"> ({t("admin.sidebar.currentSection")})</span>}
        </span>
        {!isOpen && group.items.map((item) => <NavWaitingCount key={item.key} item={item} />)}
        <ChevronDown
          size={16}
          aria-hidden
          className={cn(
            "shrink-0 transition-transform duration-200 motion-reduce:transition-none",
            isOpen && "rotate-180",
          )}
        />
      </button>
      <div
        id={listId}
        inert={!isOpen}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none",
          isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        {/* Clips the closed list; the padding leaves room for the focus ring. */}
        <div className="-mx-1.5 min-h-0 overflow-hidden px-1.5">
          <ul className="flex flex-col gap-1 py-1.5">
            {group.items.map((item) => (
              <li key={item.key}>
                <SectionLink item={item} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function SectionLink({ item, onNavigate }: { item: AdminNavItem; onNavigate?: () => void }) {
  const { t } = useTranslation();
  return (
    <NavLink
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
      <span className="min-w-0 flex-1">{t(item.labelPath)}</span>
      <NavWaitingCount item={item} />
    </NavLink>
  );
}
