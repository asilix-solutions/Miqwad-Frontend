/**
 * @file AdminAuditLogPage.tsx
 * @description Admin page for viewing and exporting the system audit log.
 */

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuditLogsQuery } from "../hooks/useAdminQueries";
import { DataTable } from "../components/shared/DataTable";
import { Can } from "@shared/auth/Can";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "../components/shared/StatusBadge";
import { formatDate } from "@shared/lib/formatDate";
import { Download, ChevronRight, ChevronLeft } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AuditLogEntry, AuditAction, AuditLogFilter } from "@modules/audit/types";
import { AuditDetailDrawer } from "../components/audit/AuditDetailDrawer";
import { toast } from "sonner";

// Real backend action vocabulary is limited to create/update/delete (see
// audit.adapter.ts) — no approve/reject/suspend/etc., which were mock-only.
const AUDIT_ACTIONS: AuditAction[] = ["create", "update", "delete"];
const SEARCH_DEBOUNCE_MS = 400;
/** The latest records, only to list the module names that exist in the log. */
const MODULE_SAMPLE = { page: 1, pageSize: 100 };

export function AdminAuditLogPage() {
  const { t, i18n } = useTranslation();

  // The server takes one field filter at a time, so choosing one replaces the other.
  const [filter, setFilter] = useState<AuditLogFilter | undefined>(undefined);
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const pageSize = 20;

  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);

  const { data, isLoading, error } = useAuditLogsQuery({
    page,
    pageSize,
    filter,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });
  const sample = useAuditLogsQuery(MODULE_SAMPLE);

  const moduleFilter = filter?.by === "EntityName" ? filter.value : "all";
  const actionFilter = filter?.by === "Action" ? filter.value : "all";

  const applyFilter = (next: AuditLogFilter | undefined) => {
    setFilter(next);
    setSearch("");
    setPage(1);
  };

  // The record number is applied once typing pauses.
  useEffect(() => {
    const value = search.trim();
    const applied = filter?.by === "EntityId" ? filter.value : "";
    if (value === applied) return;
    if (!value && filter?.by !== "EntityId") return;
    const timer = window.setTimeout(() => {
      setFilter(value ? { by: "EntityId", value } : undefined);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [search, filter]);

  // No export endpoint exists on the real backend — build the CSV
  // client-side from the currently-loaded (already filtered) page.
  const handleExport = () => {
    const rows = data?.items ?? [];
    if (rows.length === 0) {
      toast.error(t("common.errorTitle"));
      return;
    }
    const csvRows = [
      "ID,Date,Actor,Action,Module,Summary",
      ...rows.map(
        (l) => `${l.id},${l.createdAt},"${l.actorName}",${l.action},${l.module},"${l.summaryEn}"`,
      ),
    ];
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "audit-logs.csv";
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success(t("superAdmin.audit.exported"));
  };

  // Backend has no fixed module taxonomy — offer the entity names that have
  // actually appeared in the latest records instead of a guessed list.
  const moduleOptions = useMemo(() => {
    const names = new Set<string>();
    for (const entry of [...(sample.data?.items ?? []), ...(data?.items ?? [])])
      if (entry.entityType) names.add(entry.entityType);
    if (moduleFilter !== "all") names.add(moduleFilter);
    return Array.from(names).sort();
  }, [sample.data, data, moduleFilter]);

  const columns = [
    {
      key: "createdAt",
      header: t("superAdmin.audit.columns.time"),
      render: (row: AuditLogEntry) => (
        <span dir="ltr" className="text-sm tabular-nums whitespace-nowrap">
          {formatDate(row.createdAt, i18n.language)}
        </span>
      ),
    },
    {
      key: "actor",
      header: t("superAdmin.audit.columns.actor"),
      render: (row: AuditLogEntry) => (
        <div className="flex flex-col">
          <span className="font-medium">{row.actorName}</span>
          <span className="text-xs text-[var(--color-muted)]">{row.actorRole}</span>
        </div>
      ),
    },
    {
      key: "action",
      header: t("superAdmin.audit.columns.action"),
      render: (row: AuditLogEntry) => (
        <StatusBadge kind="audit" status={row.action} />
      ),
    },
    {
      key: "module",
      header: t("superAdmin.audit.columns.module"),
      render: (row: AuditLogEntry) => (
        <span className="text-sm">{row.module}</span>
      ),
    },
    {
      key: "summary",
      header: t("superAdmin.audit.columns.summary"),
      render: (row: AuditLogEntry) => (
        <span className="text-sm line-clamp-2 max-w-[300px]">
          {i18n.language === "ar" ? row.summaryAr : row.summaryEn}
        </span>
      ),
    },
  ];

  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-ink-body)]">
          {t("superAdmin.audit.title")}
        </h1>
        <p className="text-sm text-[var(--color-muted)]">
          {t("superAdmin.audit.subtitle")}
        </p>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap gap-3 items-center mb-4">
        <Select value={moduleFilter} onValueChange={(val) => applyFilter(val === "all" ? undefined : { by: "EntityName", value: val })} dir="rtl">
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder={t("superAdmin.audit.filters.allModules")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("superAdmin.audit.filters.allModules")}</SelectItem>
            {moduleOptions.map((m) => (
              <SelectItem key={m} value={m}>
                {m.toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={actionFilter} onValueChange={(val) => applyFilter(val === "all" ? undefined : { by: "Action", value: val })} dir="rtl">
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder={t("superAdmin.audit.filters.allActions")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("superAdmin.audit.filters.allActions")}</SelectItem>
            {AUDIT_ACTIONS.map((a) => (
              <SelectItem key={a} value={a}>
                {t(`superAdmin.audit.actions.${a}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <input
          type="date"
          dir="ltr"
          aria-label={t("superAdmin.audit.filters.dateFrom")}
          value={dateFrom}
          onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
          className="h-[var(--size-input-h)] rounded-[var(--radius-md)] border border-input px-3 bg-white text-sm"
        />

        <input
          type="date"
          dir="ltr"
          aria-label={t("superAdmin.audit.filters.dateTo")}
          value={dateTo}
          onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
          className="h-[var(--size-input-h)] rounded-[var(--radius-md)] border border-input px-3 bg-white text-sm"
        />

        <Input
          placeholder={t("superAdmin.audit.searchPlaceholder")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label={t("superAdmin.audit.searchPlaceholder")}
          className="w-full sm:w-[250px]"
        />

        <div className="ms-auto">
          <Can permission="audit.export">
            <Button
              variant="outline"
              onClick={handleExport}
              className="gap-2"
            >
              <Download size={16} />
              {t("superAdmin.audit.export")}
            </Button>
          </Can>
        </div>
      </div>

      <p className="text-xs text-[var(--color-muted)]">{t("superAdmin.audit.filters.oneAtATime")}</p>

      {/* Table */}
      <div className="rounded-md border border-[var(--color-divider)] bg-white shadow-sm">
        <DataTable<AuditLogEntry>
          rows={data?.items ?? []}
          columns={columns}
          isLoading={isLoading}
          isError={!!error}
          getRowKey={(row) => String(row.id)}
          emptyText={t("superAdmin.audit.empty")}
          onRowClick={(row) => setSelectedEntry(row)}
        />
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-4 mt-4">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage(p => Math.max(1, p - 1))}
          >
            {i18n.language === "ar" ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </Button>
          <span className="text-sm font-medium">
            {t("superAdmin.audit.pageOf", { page: data?.page ?? page, total: totalPages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
          >
            {i18n.language === "ar" ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </Button>
        </div>
      )}

      {/* Detail Drawer */}
      {selectedEntry && (
        <AuditDetailDrawer
          entry={selectedEntry}
          open={!!selectedEntry}
          onOpenChange={(open: boolean) => !open && setSelectedEntry(null)}
        />
      )}
    </div>
  );
}
