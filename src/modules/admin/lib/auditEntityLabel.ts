import type { TFunction } from "i18next";
import type { AuditLogEntry } from "@modules/audit/types";

/** Join tables are logged under their .NET type, such as "Dictionary`2". */
const JOIN_TABLE = /^Dictionary\b/;

/** The log carries table names ("SubscriptionPlans"); labels are keyed in the singular. */
function labelKeys(entityName: string): string[] {
  if (JOIN_TABLE.test(entityName)) return ["linkedData"];
  return [
    entityName,
    entityName.replace(/ies$/, "y"),
    entityName.replace(/s$/, ""),
    entityName.replace(/es$/, ""),
  ];
}

function knownLabel(entityName: string | undefined, t: TFunction): string | undefined {
  if (!entityName) return undefined;
  for (const key of labelKeys(entityName)) {
    const label = t(`superAdmin.audit.entities.${key}`, { defaultValue: "" });
    if (label) return label;
  }
  return undefined;
}

/**
 * Readable name of an audited record. The server publishes no list of its
 * names, so an unknown one reads as a plain "record".
 */
export function auditEntityLabel(entityName: string | undefined, t: TFunction): string {
  return knownLabel(entityName, t) ?? t("superAdmin.audit.entities.other");
}

/** Same, but an unknown table keeps its server name so the row stays identifiable. */
export function auditTableLabel(entityName: string | undefined, t: TFunction): string {
  return knownLabel(entityName, t) ?? entityName ?? t("superAdmin.audit.entities.other");
}

/** The server's own table name, or null when it only repeats the label or says nothing. */
export function auditTableTechnicalName(
  entityName: string | undefined,
  t: TFunction,
): string | null {
  if (!entityName || JOIN_TABLE.test(entityName)) return null;
  return auditTableLabel(entityName, t) === entityName ? null : entityName;
}

/** One line such as "Update Subscription plan #5". */
export function auditSummary(
  entry: Pick<AuditLogEntry, "action" | "entityType" | "entityId">,
  t: TFunction,
): string {
  const text = `${t(`superAdmin.audit.actions.${entry.action}`)} ${auditTableLabel(entry.entityType, t)}`;
  return entry.entityId ? `${text} #${entry.entityId}` : text;
}
