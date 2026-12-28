/** What the admin chose for the sidebar on this device: its width and which groups are open. */
import type { AdminNavGroupId } from "../config/adminNavigation";

export interface SidebarPreferences {
  /** Desktop only: icons with short labels instead of the full menu. */
  isCompact: boolean;
  /** Only the groups that were opened or closed; the others follow the defaults. */
  groups: Partial<Record<AdminNavGroupId, boolean>>;
}

/** Daily work, so it is open until the admin closes it. */
const OPEN_BY_DEFAULT: AdminNavGroupId = "operations";

/** Reads the stored value; anything unexpected falls back to the defaults. */
export function parseSidebarPreferences(stored: unknown): SidebarPreferences {
  const value = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const groups = value.groups && typeof value.groups === "object" ? value.groups : {};
  return {
    isCompact: value.isCompact === true,
    groups: Object.fromEntries(
      Object.entries(groups).filter(([, isOpen]) => typeof isOpen === "boolean"),
    ),
  };
}

export function isGroupOpen(
  groups: SidebarPreferences["groups"],
  id: AdminNavGroupId,
  activeId: AdminNavGroupId | undefined,
): boolean {
  return groups[id] ?? (id === OPEN_BY_DEFAULT || id === activeId);
}
