import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Boxes, Coins, Layers, Store } from "lucide-react";
import { ProviderCard, ProviderStatCard } from "@shared/provider-ui";
import { cn } from "@shared/lib/utils";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import { formatFinanceCount } from "@modules/dealer-finance/lib/financeFormat";
import { Skeleton } from "@/components/ui/skeleton";
import type { StockStatusKey, WarehouseSummary as Summary } from "../types";
import { STOCK_STATUS_KEYS, stockShares } from "../lib/warehouseView";
import { STATUS_DOT } from "../lib/stockStatusStyle";
import { WarehouseErrorPanel } from "./WarehouseErrorPanel";

/** Card values shrink on narrow 2-column grids so long amounts never overflow. */
function CardValue({ children }: { children: ReactNode }) {
  return (
    <span className="block text-xl leading-tight sm:text-2xl xl:text-[1.75rem]">{children}</span>
  );
}

const STATUS_RING: Record<StockStatusKey, string> = {
  inStock: "ring-[var(--color-success-500)] bg-[var(--color-success-50)]",
  lowStock: "ring-[var(--color-warning-500)] bg-[var(--color-warning-50)]",
  outOfStock: "ring-[var(--color-danger-500)] bg-[var(--color-danger-50)]",
};

const STATUS_COUNT: Record<StockStatusKey, keyof Summary> = {
  inStock: "inStockItems",
  lowStock: "lowStockItems",
  outOfStock: "outOfStockItems",
};

interface WarehouseSummaryProps {
  summary: Summary | undefined;
  loading: boolean;
  refreshing: boolean;
  error: unknown;
  onRetry: () => void;
  /** The stock status filter currently applied to the Stock tab. */
  activeStatus: StockStatusKey | null;
  /** Applies (or, when already applied, clears) a status filter on the Stock tab. */
  onStatus: (status: StockStatusKey | null) => void;
}

/**
 * Headline figures from `GET /warehouse/summary`: four totals, then a stock
 * health panel. The health panel shows the in / low / out split as one bar,
 * and each part is a button that filters the Stock tab.
 */
export function WarehouseSummary({
  summary,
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

  if (error && !summary) return <WarehouseErrorPanel error={error} onRetry={onRetry} />;

  const counts: Record<StockStatusKey, number> = {
    inStock: summary?.inStockItems ?? 0,
    lowStock: summary?.lowStockItems ?? 0,
    outOfStock: summary?.outOfStockItems ?? 0,
  };
  const shares = stockShares(counts);
  const hasItems = (summary?.items ?? 0) > 0;

  return (
    <section
      aria-label={t("warehouse.summary.label")}
      aria-busy={loading || refreshing}
      className={cn("space-y-3 transition-opacity sm:space-y-4", refreshing && "opacity-70")}
    >
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <ProviderStatCard
          label={t("warehouse.summary.items")}
          value={summary ? <CardValue>{count(summary.items)}</CardValue> : ""}
          icon={<Layers className="h-5 w-5" aria-hidden />}
          tone="info"
          loading={loading}
          trend={t("warehouse.summary.itemsHint")}
        />
        <ProviderStatCard
          label={t("warehouse.summary.quantity")}
          value={summary ? <CardValue>{count(summary.totalQuantity)}</CardValue> : ""}
          icon={<Boxes className="h-5 w-5" aria-hidden />}
          tone="neutral"
          loading={loading}
          trend={t("warehouse.summary.quantityHint")}
        />
        <ProviderStatCard
          label={t("warehouse.summary.value")}
          value={
            summary ? (
              <CardValue>
                <FinanceMoney value={summary.stockValue} currency={summary.currency} />
              </CardValue>
            ) : (
              ""
            )
          }
          icon={<Coins className="h-5 w-5" aria-hidden />}
          tone="brand"
          loading={loading}
          trend={t("warehouse.summary.valueHint")}
        />
        <ProviderStatCard
          label={t("warehouse.summary.dealers")}
          value={summary ? <CardValue>{count(summary.dealers)}</CardValue> : ""}
          icon={<Store className="h-5 w-5" aria-hidden />}
          tone="neutral"
          loading={loading}
          trend={t("warehouse.summary.dealersHint")}
        />
      </div>

      <ProviderCard className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--color-ink-body)]">
            {t("warehouse.summary.health")}
          </h2>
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
            const value = summary ? (summary[STATUS_COUNT[key]] as number) : 0;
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
