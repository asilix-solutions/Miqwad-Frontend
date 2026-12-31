import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "../shared/StatusBadge";
import { formatDate } from "@shared/lib/formatDate";
import type { AuditLogEntry } from "@modules/audit/types";
import { auditSummary, auditTableLabel } from "../../lib/auditEntityLabel";

const DATE_AND_TIME: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
};

export interface AuditDetailDrawerProps {
  entry: AuditLogEntry | null;
  actorName: string;
  actorEmail: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AuditDetailDrawer({
  entry,
  actorName,
  actorEmail,
  open,
  onOpenChange,
}: AuditDetailDrawerProps) {
  const { t, i18n } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[85vh] overflow-y-auto">
        {!entry ? null : (
          <>
            <DialogHeader className="text-start sm:text-start">
              <DialogTitle>{t("superAdmin.audit.detail.title")}</DialogTitle>
              <div className="flex items-center gap-3 pt-2">
                <StatusBadge kind="audit" status={entry.action} />
                <span className="text-sm font-medium">{auditTableLabel(entry.entityType, t)}</span>
                <span className="text-sm text-[var(--color-muted)] flex-1 text-end">
                  {formatDate(entry.createdAt, i18n.language, DATE_AND_TIME)}
                </span>
              </div>
            </DialogHeader>

            <div className="grid grid-cols-1 gap-3 py-4 text-start">
              <div>
                <div className="text-xs text-[var(--color-muted)]">{t("superAdmin.audit.columns.actorName")}</div>
                <div className="text-sm text-[var(--color-ink-body)]">
                  <bdi>{actorName}</bdi>
                </div>
              </div>

              <div>
                <div className="text-xs text-[var(--color-muted)]">{t("superAdmin.audit.columns.actorEmail")}</div>
                <div className="text-sm text-[var(--color-ink-body)]">
                  <bdi>{actorEmail}</bdi>
                </div>
              </div>

              {(entry.entityType || entry.entityId) && (
                <div>
                  <div className="text-xs text-[var(--color-muted)]">{t("superAdmin.audit.columns.itemType")}</div>
                  <div className="text-sm text-[var(--color-ink-body)]">
                    {auditTableLabel(entry.entityType, t)}{" "}
                    <bdi dir="ltr" className="text-xs text-[var(--color-muted)]">
                      {entry.entityType} {entry.entityId ? `#${entry.entityId}` : ""}
                    </bdi>
                  </div>
                </div>
              )}

              {entry.ipAddress && (
                <div>
                  <div className="text-xs text-[var(--color-muted)]">{t("superAdmin.audit.detail.ip")}</div>
                  <div className="text-sm text-[var(--color-ink-body)] font-mono">
                    <bdi>{entry.ipAddress}</bdi>
                  </div>
                </div>
              )}

              <div>
                <div className="text-xs text-[var(--color-muted)]">{t("superAdmin.audit.detail.summary")}</div>
                <div className="text-sm text-[var(--color-ink-body)]">
                  {auditSummary(entry, t)}
                </div>
              </div>

              {entry.metadata && Object.keys(entry.metadata).length > 0 && (
                <div>
                  <div className="text-xs text-[var(--color-muted)]">{t("superAdmin.audit.detail.metadata")}</div>
                  <pre dir="ltr" className="mt-1 text-xs bg-[var(--color-surface-2)] border border-[var(--color-divider)] rounded-[var(--radius-md)] p-3 overflow-auto max-h-[240px]">
                    {JSON.stringify(entry.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <DialogFooter className="border-t border-[var(--color-divider)] pt-4 sm:justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t("common.close")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
