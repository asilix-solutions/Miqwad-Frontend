import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProviderCard, ProviderInput, ProviderSelect } from "@shared/provider-ui";
import type { AuditAction, AuditLogFilter } from "@modules/audit/types";
import { auditTableLabel } from "../../lib/auditEntityLabel";

// Real backend action vocabulary is limited to create/update/delete (see
// audit.adapter.ts) — no approve/reject/suspend/etc., which were mock-only.
const AUDIT_ACTIONS: AuditAction[] = ["create", "update", "delete"];
const ALL = "all";

interface AuditFiltersProps {
  filter: AuditLogFilter | undefined;
  search: string;
  dateFrom: string;
  dateTo: string;
  /** Server table names seen in the log. */
  tables: string[];
  onFilterChange: (filter: AuditLogFilter | undefined) => void;
  onSearchChange: (search: string) => void;
  onDateFromChange: (date: string) => void;
  onDateToChange: (date: string) => void;
  onClear: () => void;
}

/** Table, action, dates and record number in one card; every choice applies at once. */
export function AuditFilters({
  filter,
  search,
  dateFrom,
  dateTo,
  tables,
  onFilterChange,
  onSearchChange,
  onDateFromChange,
  onDateToChange,
  onClear,
}: AuditFiltersProps) {
  const { t, i18n } = useTranslation();
  const uid = useId();
  const pick = (by: AuditLogFilter["by"]) => (value: string) =>
    onFilterChange(value === ALL ? undefined : { by, value });

  const tableOptions = tables
    .map((value) => ({ value, label: auditTableLabel(value, t) }))
    .sort((a, b) => a.label.localeCompare(b.label, i18n.language));

  return (
    <ProviderCard
      role="search"
      aria-label={t("superAdmin.audit.filters.label")}
      className="space-y-3 p-4 sm:p-5"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <ProviderSelect
          dir={i18n.dir()}
          id={`${uid}-table`}
          label={t("superAdmin.audit.columns.table")}
          value={filter?.by === "EntityName" ? filter.value : ALL}
          onValueChange={pick("EntityName")}
          options={[
            { value: ALL, label: t("superAdmin.audit.filters.allTables") },
            ...tableOptions,
          ]}
        />
        <ProviderSelect
          dir={i18n.dir()}
          id={`${uid}-action`}
          label={t("superAdmin.audit.columns.action")}
          value={filter?.by === "Action" ? filter.value : ALL}
          onValueChange={pick("Action")}
          options={[
            { value: ALL, label: t("superAdmin.audit.filters.allActions") },
            ...AUDIT_ACTIONS.map((value) => ({
              value,
              label: t(`superAdmin.audit.actions.${value}`),
            })),
          ]}
        />
        <ProviderInput
          id={`${uid}-from`}
          type="date"
          label={t("superAdmin.audit.filters.dateFrom")}
          value={dateFrom}
          max={dateTo || undefined}
          onChange={(event) => onDateFromChange(event.target.value)}
        />
        <ProviderInput
          id={`${uid}-to`}
          type="date"
          label={t("superAdmin.audit.filters.dateTo")}
          value={dateTo}
          min={dateFrom || undefined}
          onChange={(event) => onDateToChange(event.target.value)}
        />
        <ProviderInput
          id={`${uid}-record`}
          inputMode="numeric"
          label={t("superAdmin.audit.filters.recordNumber")}
          placeholder={t("superAdmin.audit.searchPlaceholder")}
          leadingIcon={<Search className="size-4" />}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>

      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--color-muted)]">
          {t("superAdmin.audit.filters.oneAtATime")}
        </p>
        {(filter || search || dateFrom || dateTo) && (
          <Button type="button" variant="ghost" size="sm" onClick={onClear}>
            <X aria-hidden className="size-4" />
            {t("superAdmin.audit.filters.clear")}
          </Button>
        )}
      </div>
    </ProviderCard>
  );
}
