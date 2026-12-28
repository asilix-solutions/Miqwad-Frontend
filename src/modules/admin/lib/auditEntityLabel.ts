import type { TFunction } from "i18next";

/** Join tables are logged under their .NET type, such as "Dictionary`2". */
const JOIN_TABLE = /^Dictionary\b/;

/**
 * Readable name of an audited record. The server sends its internal class name
 * and publishes no list of them, so an unknown one reads as a plain "record".
 */
export function auditEntityLabel(entityName: string | undefined, t: TFunction): string {
  const key = entityName && JOIN_TABLE.test(entityName) ? "linkedData" : entityName;
  const other = t("superAdmin.audit.entities.other");
  return key ? t(`superAdmin.audit.entities.${key}`, { defaultValue: other }) : other;
}
