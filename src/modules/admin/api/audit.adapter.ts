/**
 * @file audit.adapter.ts
 * @description Adapts the real `GET /api/auditlogs` contract onto the
 * frontend's `AuditLogEntry` / `PaginatedResponse<AuditLogEntry>` shape.
 *
 * Confirmed live response envelope: `{ success, message, data: { items,
 * pageNumber, pageSize, totalCount, totalPages }, errors }`. Item fields:
 * `id, entityName, action, entityId, oldValues, newValues, userId,
 * ipAddress, createdAt` — no actor name/role and no business-level module
 * taxonomy. The server filters by ONE field (`FilterBy`/`FilterValue`) plus a
 * date range, over the whole log; see `auditLogParams`.
 */
import { dayBoundary } from "@shared/lib/dayBoundary";
import type { AuditAction, AuditLogEntry, AuditLogQuery } from "@modules/audit/types";
import type { PaginatedResponse } from "@shared/types/api";

export interface RawAuditLogItem {
  id: number;
  entityName: string;
  action: string;
  entityId: string;
  oldValues: string | null;
  newValues: string | null;
  /** Null for background jobs and anonymous requests. */
  userId: number | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface RawAuditLogPage {
  items: RawAuditLogItem[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

/**
 * The docs list Added, Modified and Deleted; the other names are defensive.
 * Anything unrecognized falls back to "update" rather than a raw value, so the
 * StatusBadge/i18n lookup in AdminAuditLogPage never renders an
 * untranslated key.
 */
const ACTION_MAP: Record<string, AuditLogEntry["action"]> = {
  Added: "create",
  Modified: "update",
  Updated: "update",
  Deleted: "delete",
  Removed: "delete",
};

const ACTION_LABEL_AR: Record<string, string> = {
  Added: "أضاف",
  Modified: "عدّل",
  Updated: "عدّل",
  Deleted: "حذف",
  Removed: "حذف",
};

function parseJsonSafe(raw: string | null): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : { value: parsed };
  } catch {
    return { raw };
  }
}

function adaptAuditLogItem(raw: RawAuditLogItem): AuditLogEntry {
  const metadata: Record<string, unknown> = {};
  const oldValues = parseJsonSafe(raw.oldValues);
  const newValues = parseJsonSafe(raw.newValues);
  if (oldValues) metadata.oldValues = oldValues;
  if (newValues) metadata.newValues = newValues;

  const actionAr = ACTION_LABEL_AR[raw.action] ?? raw.action;

  return {
    id: raw.id,
    actorId: String(raw.userId ?? ""),
    // Backend gap: the audit log only returns a numeric userId, no actor
    // name/role. TODO: resolve via GET /api/Users/{id} (batched) once that
    // lookup is cheap enough, or once the backend enriches this itself.
    actorName: raw.userId ? `#${raw.userId}` : "—",
    actorRole: "",
    action: ACTION_MAP[raw.action] ?? "update",
    module: raw.entityName.toLowerCase(),
    entityType: raw.entityName,
    entityId: raw.entityId,
    summaryAr: `${actionAr} ${raw.entityName} #${raw.entityId}`,
    summaryEn: `${raw.action} ${raw.entityName} #${raw.entityId}`,
    metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
    ipAddress: raw.ipAddress || undefined,
    createdAt: raw.createdAt,
  };
}

/** Documented server names of the actions, for `FilterBy=Action`. */
const ACTION_WIRE: Record<AuditAction, string> = {
  create: "Added",
  update: "Modified",
  delete: "Deleted",
};

/** Query params of `GET /api/auditlogs`; unset filters are omitted. */
export function auditLogParams(query: AuditLogQuery): Record<string, unknown> {
  const { filter } = query;
  const value =
    filter?.by === "Action" ? ACTION_WIRE[filter.value as AuditAction] : filter?.value.trim();
  return {
    PageNumber: query.page,
    PageSize: query.pageSize,
    SortBy: "CreatedAt",
    SortDescending: true,
    FilterBy: value ? filter?.by : undefined,
    FilterValue: value || undefined,
    DateFilterBy: query.dateFrom || query.dateTo ? "CreatedAt" : undefined,
    FromDate: query.dateFrom ? dayBoundary(query.dateFrom, "start") : undefined,
    ToDate: query.dateTo ? dayBoundary(query.dateTo, "end") : undefined,
  };
}

export function adaptAuditLogsResponse(raw: RawAuditLogPage): PaginatedResponse<AuditLogEntry> {
  return {
    items: raw.items.map(adaptAuditLogItem),
    page: raw.pageNumber,
    pageSize: raw.pageSize,
    total: raw.totalCount,
    totalPages: raw.totalPages,
  };
}
