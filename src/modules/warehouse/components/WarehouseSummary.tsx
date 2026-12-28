import { useTranslation } from "react-i18next";
import { ProviderCard } from "@shared/provider-ui";
import { cn } from "@shared/lib/utils";
import { formatFinanceCount } from "@modules/dealer-finance/lib/financeFormat";
import { Skeleton } from "@/components/ui/skeleton";
import type { StockCounts, StockStatusKey } from "../types";
import { STOCK_STATUS_KEYS, stockShares } from "../lib/warehouseView";
import { STATUS_DOT } from "../lib/stockStatusStyle";
import { WarehouseErrorPanel } from "./WarehouseErrorPanel";

const STATUS_RING: Record<StockStatusKey, string> = {
  inStock: "ring-[var(--color-success-500)] bg-[var(--color-success-50)]",
  lowStock: "ring-[var(--color-warning-500)] bg-[var(--color-warning-50)]",
  outOfStock: "ring-[var(--color-danger-500)] bg-[var(--color-danger-50)]",
};

const NO_COUNTS: StockCounts = { inStock: 0, lowStock: 0, outOfStock: 0 };

interface WarehouseSummaryProps {
  counts: StockCounts | undefined;
  loading: boolean;
  refreshing: boolean;
  error: unknown;
  onRetry: () => void;
  /** The stock status filter currently applied to the list. */
  activeStatus: StockStatusKey | null;
  /** Applies (or, when already applied, clears) a status filter on the list. */
  onStatus: (status: StockStatusKey | null) => void;
}

/**
 * Stock health: the in / low / out split of the products as one bar, and each
 * part is a button that filters the list below.
 */
export function WarehouseSummary({
  counts,
  loading,
  refreshing,
  error,
  onRetry,
  activeStatus,
  onStatus,
}: WarehouseSummaryProps) {
  const { t, i18n } = useTranslation();
  const count = (value: number) => formatFinanceCount(value, i18n.language);
  const percent = new Intl.NumberFormat(i18n.language.startsWith("ar") ? "ar-SA" : "en-US", {
    style: "percent",
    maximumFractionDigits: 0,
  });

  if (error && !counts) return <WarehouseErrorPanel error={error} onRetry={onRetry} />;

  const values = counts ?? NO_COUNTS;
  const shares = stockShares(values);
  const total = values.inStock + values.lowStock + values.outOfStock;
  const hasItems = total > 0;

  return (
    <section
      aria-label={t("warehouse.summary.label")}
      aria-busy={loading || refreshing}
      className={cn("transition-opacity", refreshing && "opacity-70")}
    >
      <ProviderCard className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-base font-bold text-[var(--color-ink-body)]">
              {t("warehouse.summary.health")}
            </h2>
            {counts && (
              <span className="text-sm font-medium text-[var(--color-muted)]">
                {t("warehouse.summary.total", { formatted: count(total) })}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            {hasItems || loading
              ? t("warehouse.summary.healthHint")
              : t("warehouse.summary.healthEmpty")}
          </p>
        </div>

        {loading ? (
          <Skeleton className="h-2.5 w-full rounded-full" />
        ) : (
          <div
            aria-hidden
            className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--color-surface-2)]"
          >
            {STOCK_STATUS_KEYS.map((key) =>
              shares[key] > 0 ? (
                <span
                  key={key}
                  className={cn("h-full transition-[width] duration-300", STATUS_DOT[key])}
                  style={{ width: `${shares[key] * 100}%` }}
                />
              ) : null,
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
          {STOCK_STATUS_KEYS.map((key) => {
            const selected = activeStatus === key;
            const label = t(`warehouse.status.${key}`);
            const value = values[key];
            return (
              <button
                key={key}
                type="button"
                disabled={loading}
                aria-pressed={selected}
                aria-label={t("warehouse.summary.showStatus", {
                  status: label,
                  count: count(value),
                })}
                onClick={() => onStatus(selected ? null : key)}
                className={cn(
                  "flex min-h-14 items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-divider)] px-3 py-2.5 text-start transition-colors outline-none",
                  "hover:bg-[var(--color-surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40",
                  "disabled:cursor-default disabled:opacity-60",
                  selected && cn("border-transparent ring-2", STATUS_RING[key]),
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden
                    className={cn("size-2.5 shrink-0 rounded-full", STATUS_DOT[key])}
                  />
                  <span className="truncate text-sm font-medium text-[var(--color-ink-body)]">
                    {label}
                  </span>
                  {selected && (
                    <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-ink-body)]">
                      {t("warehouse.summary.selected")}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-baseline gap-2">
                  {loading ? (
                    <Skeleton className="h-5 w-10 rounded" />
                  ) : (
                    <>
                      <bdi className="text-lg font-bold text-[var(--color-ink-body)] tabular-nums">
                        {count(value)}
                      </bdi>
                      {hasItems && (
                        <bdi className="text-xs text-[var(--color-muted)] tabular-nums">
                          {percent.format(shares[key])}
                        </bdi>
                      )}
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </ProviderCard>
    </section>
  );
}
