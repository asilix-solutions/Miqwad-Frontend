/**
 * @file AdminAuditLogPage.tsx
 * @description Admin page for viewing and exporting the system audit log.
 */

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuditLogsQuery } from "../hooks/useAdminQueries";
import { useAuditActors } from "../hooks/useAuditActors";
import { DataTable } from "../components/shared/DataTable";
import { Can } from "@shared/auth/Can";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "../components/shared/StatusBadge";
import { formatDate } from "@shared/lib/formatDate";
import { Download, ChevronRight, ChevronLeft } from "lucide-react";
import type { AuditLogEntry, AuditLogFilter } from "@modules/audit/types";
import { AuditDetailDrawer } from "../components/audit/AuditDetailDrawer";
import { AuditFilters } from "../components/audit/AuditFilters";
import { auditSummary, auditTableLabel } from "../lib/auditEntityLabel";
import { toast } from "sonner";

const SEARCH_DEBOUNCE_MS = 400;
/** The latest records, only to list the table names that exist in the log. */
const TABLE_SAMPLE = { page: 1, pageSize: 100 };
const TIME_OF_DAY: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };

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
  const sample = useAuditLogsQuery(TABLE_SAMPLE);
  const actors = useAuditActors(data?.items ?? []);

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
    const cell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const csvRows = [
      ["id", "time", "actorName", "actorEmail", "action", "itemType", "summary"].map((key) =>
        cell(t(`superAdmin.audit.columns.${key}`)),
      ),
      ...rows.map((row) =>
        [
          row.id,
          row.createdAt,
          actors.nameOf(row.actorId),
          actors.emailOf(row.actorId),
          t(`superAdmin.audit.actions.${row.action}`),
          auditTableLabel(row.entityType, t),
          auditSummary(row, t),
        ].map(cell),
      ),
    ];
    // The BOM makes Excel read the Arabic text as UTF-8.
    const csv = `\uFEFF${csvRows.map((row) => row.join(",")).join("\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "audit-logs.csv";
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success(t("superAdmin.audit.exported"));
  };

  // The backend publishes no list of tables — offer the names that have
  // actually appeared in the latest records instead of a guessed list.
  const tableNames = useMemo(() => {
    const names = new Set<string>();
    for (const entry of [...(sample.data?.items ?? []), ...(data?.items ?? [])])
      if (entry.entityType) names.add(entry.entityType);
    if (filter?.by === "EntityName") names.add(filter.value);
    return Array.from(names);
  }, [sample.data, data, filter]);

  const columns = [
    {
      key: "createdAt",
      header: t("superAdmin.audit.columns.time"),
      render: (row: AuditLogEntry) => (
        <div className="flex flex-col whitespace-nowrap tabular-nums">
          <span>{formatDate(row.createdAt, i18n.language)}</span>
          <span className="text-xs text-[var(--color-muted)]">
            {formatDate(row.createdAt, i18n.language, TIME_OF_DAY)}
          </span>
        </div>
      ),
    },
    {
      key: "actorName",
      header: t("superAdmin.audit.columns.actorName"),
      render: (row: AuditLogEntry) =>
        actors.isPending(row.actorId) ? (
          <Skeleton className="h-3.5 w-28 rounded" />
        ) : (
          <span className="line-clamp-2 max-w-56 min-w-32 font-medium whitespace-normal">
            <bdi>{actors.nameOf(row.actorId)}</bdi>
          </span>
        ),
    },
    {
      key: "actorEmail",
      header: t("superAdmin.audit.columns.actorEmail"),
      render: (row: AuditLogEntry) =>
        actors.isPending(row.actorId) ? (
          <Skeleton className="h-3.5 w-36 rounded" />
        ) : (
          <bdi>{actors.emailOf(row.actorId)}</bdi>
        ),
    },
    {
      key: "action",
      header: t("superAdmin.audit.columns.action"),
      render: (row: AuditLogEntry) => <StatusBadge kind="audit" status={row.action} />,
    },
    {
      key: "itemType",
      header: t("superAdmin.audit.columns.itemType"),
      render: (row: AuditLogEntry) => (
        <span className="font-medium">{auditTableLabel(row.entityType, t)}</span>
      ),
    },
    {
      key: "summary",
      header: t("superAdmin.audit.columns.summary"),
      render: (row: AuditLogEntry) => (
        <span className="line-clamp-2 max-w-[300px]">{auditSummary(row, t)}</span>
      ),
    },
  ];

  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-ink-body)]">
            {t("superAdmin.audit.title")}
          </h1>
          <p className="text-sm text-[var(--color-muted)]">{t("superAdmin.audit.subtitle")}</p>
        </div>
        <Can permission="audit.export">
          <Button
            variant="outline"
            onClick={handleExport}
            disabled={actors.isAnyPending}
            className="gap-2"
          >
            <Download size={16} aria-hidden />
            {t("superAdmin.audit.export")}
          </Button>
        </Can>
      </div>

      <AuditFilters
        filter={filter}
        search={search}
        dateFrom={dateFrom}
        dateTo={dateTo}
        tables={tableNames}
        onFilterChange={applyFilter}
        onSearchChange={setSearch}
        onDateFromChange={(date) => {
          setDateFrom(date);
          setPage(1);
        }}
        onDateToChange={(date) => {
          setDateTo(date);
          setPage(1);
        }}
        onClear={() => {
          applyFilter(undefined);
          setDateFrom("");
          setDateTo("");
        }}
      />

      <DataTable<AuditLogEntry>
        rows={data?.items ?? []}
        columns={columns}
        isLoading={isLoading}
        isError={!!error}
        getRowKey={(row) => String(row.id)}
        emptyText={t("superAdmin.audit.empty")}
        errorText={t("common.errorTitle")}
        onRowClick={(row) => setSelectedEntry(row)}
      />

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-4">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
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
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            {i18n.language === "ar" ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </Button>
        </div>
      )}

      {/* Detail Drawer */}
      {selectedEntry && (
        <AuditDetailDrawer
          entry={selectedEntry}
          actorName={actors.nameOf(selectedEntry.actorId)}
          actorEmail={actors.emailOf(selectedEntry.actorId)}
          open={!!selectedEntry}
          onOpenChange={(open: boolean) => !open && setSelectedEntry(null)}
        />
      )}
    </div>
  );
}
