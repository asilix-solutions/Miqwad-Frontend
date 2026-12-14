/**
 * @file TowTruckQueueFilters.tsx
 * @description Filter row of the tow orders list: order-date presets (with a
 * custom range), sort order and "clear filters". The tracking-number search
 * sits in the list toolbar. State lives in the URL (lib/queueFilters.ts) and
 * every filter is applied by the backend.
 */
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, CalendarDays, X } from "lucide-react";
import {
  DATE_RANGES,
  activeQueueFilterCount,
  queueDateProblem,
  toCalendarDate,
  type QueueFilters,
} from "../lib/queueFilters";

interface Props {
  filters: QueueFilters;
  onChange: (patch: Partial<QueueFilters>) => void;
  onClear: () => void;
}

export function TowTruckQueueFilters({ filters, onChange, onClear }: Props) {
  const { t } = useTranslation();
  const ids = useId();
  const today = toCalendarDate(new Date());
  const activeCount = activeQueueFilterCount(filters);
  const dateProblem = queueDateProblem(filters);
  const newest = filters.sort === "newest";

  return (
    <div className="tow-ql-filters" role="group" aria-label={t("towTruck.fltGroup")}>
      <div className="tow-ql-filter-row">
        <div className="tow-ql-dates" role="group" aria-labelledby={`${ids}-date`}>
          <span id={`${ids}-date`} className="tow-ql-filter-label">
            <CalendarDays size={16} aria-hidden="true" />
            {t("towTruck.fltDate")}
          </span>
          <div className="tow-ql-segments">
            {DATE_RANGES.map((range) => (
              <button
                key={range}
                type="button"
                className="tow-ql-segment"
                aria-pressed={filters.range === range}
                onClick={() =>
                  onChange(
                    range === "custom"
                      ? { range, from: filters.from, to: filters.to }
                      : { range, from: "", to: "" },
                  )
                }
              >
                {t(`towTruck.fltRange_${range}`)}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="tow-ql-sort"
          onClick={() => onChange({ sort: newest ? "oldest" : "newest" })}
          aria-label={t(newest ? "towTruck.fltSortToOldest" : "towTruck.fltSortToNewest")}
        >
          {newest ? (
            <ArrowDownWideNarrow size={16} aria-hidden="true" />
          ) : (
            <ArrowUpNarrowWide size={16} aria-hidden="true" />
          )}
          {t(newest ? "towTruck.fltSort_newest" : "towTruck.fltSort_oldest")}
        </button>

        {activeCount > 0 && (
          <button type="button" className="tow-ql-clear" onClick={onClear}>
            <X size={16} aria-hidden="true" />
            {t("towTruck.fltClear", { count: activeCount })}
          </button>
        )}
      </div>

      {filters.range === "custom" && (
        <div className="tow-ql-custom-range">
          <label htmlFor={`${ids}-from`}>{t("towTruck.fltFrom")}</label>
          <input
            id={`${ids}-from`}
            type="date"
            dir="ltr"
            value={filters.from}
            max={filters.to || today}
            aria-invalid={dateProblem ? true : undefined}
            aria-describedby={dateProblem ? `${ids}-date-error` : `${ids}-date-hint`}
            onChange={(event) => onChange({ from: event.target.value })}
          />
          <label htmlFor={`${ids}-to`}>{t("towTruck.fltTo")}</label>
          <input
            id={`${ids}-to`}
            type="date"
            dir="ltr"
            value={filters.to}
            min={filters.from || undefined}
            max={today}
            aria-invalid={dateProblem ? true : undefined}
            aria-describedby={dateProblem ? `${ids}-date-error` : `${ids}-date-hint`}
            onChange={(event) => onChange({ to: event.target.value })}
          />
          {dateProblem ? (
            <p id={`${ids}-date-error`} className="tow-ql-field-error" role="alert">
              {t("towTruck.fltDateOrder")}
            </p>
          ) : (
            <p id={`${ids}-date-hint`} className="tow-ql-field-hint">
              {t(filters.from || filters.to ? "towTruck.fltCustomHint" : "towTruck.fltCustomEmpty")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
