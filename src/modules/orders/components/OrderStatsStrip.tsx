/**
 * @file OrderStatsStrip.tsx
 * @description Light, understated stats row above the orders table — total
 * count + a count per status over ALL orders matching the other filters, not
 * just the loaded page. Clicking a status sets the (server-side) status filter.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { orderKeys } from "../hooks/useOrdersQueries";
import { ORDER_STATUS_OPTIONS, orderStatusToI18nKey } from "../lib/orderEnums";
import { fetchOrderStatusCounts, type OrderCountFilters } from "../lib/orderStatusCounts";
import type { OrderStatus } from "../types";

interface Props {
  /** The active filters except status, so every chip keeps its own count. */
  filters: OrderCountFilters;
  activeStatus: OrderStatus | "all";
  onStatusClick: (status: OrderStatus | "all") => void;
}

export function OrderStatsStrip({ filters, activeStatus, onStatusClick }: Props) {
  const { t } = useTranslation();
  // Under `orderKeys.all`, so editing or deleting an order refreshes the counts.
  const { data: counts, isPending } = useQuery({
    queryKey: [...orderKeys.all, "statusCounts", filters],
    queryFn: ({ signal }) => fetchOrderStatusCounts(filters, signal),
    placeholderData: keepPreviousData,
  });

  const stats: { key: OrderStatus | "all"; label: string; count: number | undefined }[] = [
    {
      key: "all",
      label: t("orders.stats.total"),
      count: counts && ORDER_STATUS_OPTIONS.reduce((sum, status) => sum + counts[status], 0),
    },
    ...ORDER_STATUS_OPTIONS.map((status) => ({
      key: status,
      label: t(orderStatusToI18nKey(status)),
      count: counts?.[status],
    })),
  ];

  return (
    <div className="flex flex-wrap gap-2">
      {stats.map((stat) => (
        <button
          type="button"
          key={stat.key}
          aria-pressed={activeStatus === stat.key}
          onClick={() => onStatusClick(stat.key)}
          className={`flex items-center gap-2 rounded-[var(--radius-md)] border px-3 py-2 text-start transition-colors duration-150 ${
            activeStatus === stat.key
              ? "border-[var(--color-brand-orange)] bg-[color-mix(in_srgb,var(--color-brand-orange)_8%,var(--color-surface))]"
              : "border-[var(--color-divider)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)]"
          }`}
        >
          {/* Counts are a hint: if they fail to load, the filters still work without them. */}
          {isPending ? (
            <Skeleton className="h-4 w-6 rounded" />
          ) : (
            stat.count !== undefined && (
              <span className="text-sm font-semibold text-[var(--color-ink-body)] tabular-nums">
                {stat.count}
              </span>
            )
          )}
          <span className="text-xs text-[var(--color-muted)]">{stat.label}</span>
        </button>
      ))}
    </div>
  );
}
