/**
 * @file Data types for the Audit module.
 */

// Only "create"/"update"/"delete" are backed by the real API (mapped from
// its EF-style "Added"/"Modified"/"Deleted" action strings in
// audit.adapter.ts). The rest are legacy mock-only values kept off the
// type until the backend exposes richer, business-level audit actions.
export type AuditAction = "create" | "update" | "delete";

export interface AuditLogEntry {
  id: number;
  /** Null for background jobs and anonymous requests. */
  actorId: string | null;
  action: AuditAction;
  /** Table name as the server sends it, e.g. "SubscriptionPlans"; shown through auditEntityLabel.ts. */
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;  // arbitrary change detail (shown in drawer, dir=ltr)
  ipAddress?: string;
  createdAt: string;          // ISO
}

/** The one field filter the server accepts per request (text matches when it contains the value). */
export interface AuditLogFilter {
  by: "EntityName" | "Action" | "EntityId";
  /** For `Action`, an `AuditAction`. */
  value: string;
}

export interface AuditLogQuery {
  page: number;
  pageSize: number;
  filter?: AuditLogFilter;
  dateFrom?: string;          // yyyy-mm-dd, the user's calendar day
  dateTo?: string;            // yyyy-mm-dd, whole day included
}
