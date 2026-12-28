/**
 * Sidebar preferences shared by the layout, the desktop sidebar and the mobile
 * sheet, and kept in localStorage so they survive a reload.
 */
import { useSyncExternalStore } from "react";
import { storage, StorageKeys } from "@shared/lib/storage";
import type { AdminNavGroupId } from "../config/adminNavigation";
import { parseSidebarPreferences, type SidebarPreferences } from "../lib/sidebarPreferences";

let preferences: SidebarPreferences | null = null;
const listeners = new Set<() => void>();

function getPreferences(): SidebarPreferences {
  preferences ??= parseSidebarPreferences(storage.get<unknown>(StorageKeys.adminSidebar));
  return preferences;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function update(next: SidebarPreferences): void {
  preferences = next;
  try {
    storage.set(StorageKeys.adminSidebar, next);
  } catch {
    // Storage full or disabled: the choice still holds until the page reloads.
  }
  listeners.forEach((listener) => listener());
}

export function setGroupOpen(id: AdminNavGroupId, isOpen: boolean): void {
  const current = getPreferences();
  if (current.groups[id] === isOpen) return;
  update({ ...current, groups: { ...current.groups, [id]: isOpen } });
}

export function toggleSidebarWidth(): void {
  const current = getPreferences();
  update({ ...current, isCompact: !current.isCompact });
}

export function useSidebarPreferences(): SidebarPreferences {
  return useSyncExternalStore(subscribe, getPreferences, getPreferences);
}
