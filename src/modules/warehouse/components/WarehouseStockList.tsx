import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@shared/lib/utils";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import {
  formatFinanceDate,
  formatFinanceDateTime,
} from "@modules/dealer-finance/lib/financeFormat";
import type { WarehouseStockItem } from "../types";
import { lastUpdated, stockStatusKey } from "../lib/warehouseView";
import { ActiveBadge, StockQuantity, StockStatusBadge } from "./WarehouseBadges";

const HEAD =
  "h-11 px-3 text-[12px] font-semibold tracking-wide text-[var(--color-muted)] align-middle";
const CELL = "px-3 py-3 align-middle text-[14px] text-[var(--color-ink-body)]";
/** Product column stays visible while the table scrolls sideways (tablet). */
const STICKY =
  "sticky start-0 z-[1] bg-inherit shadow-[inset_-1px_0_0_var(--color-divider)] rtl:shadow-[inset_1px_0_0_var(--color-divider)]";

interface WarehouseStockListProps {
  rows: WarehouseStockItem[];
  loading: boolean;
  skeletonRows: number;
  /** Filters the view to one dealer (the dealer name is a button). */
  onDealer: (row: WarehouseStockItem) => void;
  /** A dealer filter is applied, so the dealer name is not a button. */
  dealerFiltered: boolean;
}

function DealerButton({
  row,
  disabled,
  onDealer,
}: {
  row: WarehouseStockItem;
  disabled: boolean;
  onDealer: (row: WarehouseStockItem) => void;
}) {
  const { t } = useTranslation();
  const name = row.dealerName ?? t("warehouse.stock.dealerUnnamed");
  if (disabled) return <bdi className="break-words">{name}</bdi>;
  return (
    <button
      type="button"
      onClick={() => onDealer(row)}
      aria-label={t("warehouse.stock.showDealer", { name })}
      className="rounded-sm text-start break-words text-[var(--color-brand-blue)] underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40"
    >
      <bdi>{name}</bdi>
    </button>
  );
}

/** Stock rows: a table from 768px, one card per product below it. */
export function WarehouseStockList(props: WarehouseStockListProps) {
  return (
    <>
      <div className="hidden md:block">
        <StockTable {...props} />
      </div>
      <div className="md:hidden">
        <StockCards {...props} skeletonRows={4} />
      </div>
    </>
  );
}

function StockTable({
  rows,
  loading,
  skeletonRows,
  onDealer,
  dealerFiltered,
}: WarehouseStockListProps) {
  const { t, i18n } = useTranslation();
  return (
    <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-[var(--shadow-1)]">
      <Table className="min-w-[56rem]" aria-busy={loading}>
        <caption className="sr-only">{t("warehouse.stock.caption")}</caption>
        <TableHeader>
          <TableRow className="bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-2)]">
            <TableHead scope="col" className={cn(HEAD, STICKY, "min-w-48 text-start")}>
              {t("warehouse.stock.service")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-start")}>
              {t("warehouse.stock.dealer")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("warehouse.stock.quantity")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("warehouse.stock.price")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("warehouse.stock.value")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-start")}>
              {t("warehouse.stock.status")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-start")}>
              {t("warehouse.stock.active")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-start")}>
              {t("warehouse.stock.updated")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading
            ? Array.from({ length: skeletonRows }, (_, index) => (
                <TableRow key={`skeleton-${index}`} className="bg-[var(--color-surface)]">
                  <TableCell className={cn(CELL, STICKY)}>
                    <Skeleton className="h-3.5 w-36 rounded" />
                  </TableCell>
                  <TableCell className={CELL}>
                    <Skeleton className="h-3.5 w-24 rounded" />
                  </TableCell>
                  {[0, 1, 2].map((cell) => (
                    <TableCell key={cell} className={CELL}>
                      <Skeleton className="ms-auto h-3.5 w-16 rounded" />
                    </TableCell>
                  ))}
                  {[0, 1].map((cell) => (
                    <TableCell key={`b-${cell}`} className={CELL}>
                      <Skeleton className="h-5 w-14 rounded-full" />
                    </TableCell>
                  ))}
                  <TableCell className={CELL}>
                    <Skeleton className="h-3.5 w-20 rounded" />
                  </TableCell>
                </TableRow>
              ))
            : rows.map((row) => {
                const status = stockStatusKey(row.stockStatus);
                const updated = lastUpdated(row);
                return (
                  <TableRow
                    key={row.providerServiceId}
                    className="border-b border-[color-mix(in_srgb,var(--color-divider)_70%,transparent)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)]"
                  >
                    <TableCell className={cn(CELL, STICKY, "max-w-72 font-bold whitespace-normal")}>
                      <bdi className="break-words">
                        {row.serviceName ?? t("warehouse.stock.unnamed")}
                      </bdi>
                    </TableCell>
                    <TableCell className={cn(CELL, "max-w-56 whitespace-normal")}>
                      <DealerButton row={row} disabled={dealerFiltered} onDealer={onDealer} />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end")}>
                      <StockQuantity value={row.quantity} status={status} />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end")}>
                      <FinanceMoney value={row.price} currency={row.currency} />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end font-semibold")}>
                      <FinanceMoney value={row.stockValue} currency={row.currency} />
                    </TableCell>
                    <TableCell className={CELL}>
                      <StockStatusBadge status={status} />
                    </TableCell>
                    <TableCell className={CELL}>
                      <ActiveBadge isActive={row.isActive} />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-[13px] text-[var(--color-muted)]")}>
                      <time
                        dateTime={updated}
                        title={formatFinanceDateTime(updated, i18n.language)}
                      >
                        {formatFinanceDate(updated, i18n.language)}
                      </time>
                    </TableCell>
                  </TableRow>
                );
              })}
        </TableBody>
      </Table>
    </div>
  );
}

function StockCards({
  rows,
  loading,
  skeletonRows,
  onDealer,
  dealerFiltered,
}: WarehouseStockListProps) {
  const { t, i18n } = useTranslation();

  if (loading) {
    return (
      <ul className="space-y-3" aria-busy>
        {Array.from({ length: skeletonRows }, (_, index) => (
          <li
            key={index}
            className="space-y-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-provider-sm)]"
          >
            <div className="flex justify-between gap-3">
              <Skeleton className="h-4 w-40 rounded" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Skeleton className="h-9 rounded" />
              <Skeleton className="h-9 rounded" />
              <Skeleton className="h-9 rounded" />
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="space-y-3" aria-label={t("warehouse.stock.caption")}>
      {rows.map((row) => {
        const status = stockStatusKey(row.stockStatus);
        const updated = lastUpdated(row);
        return (
          <li
            key={row.providerServiceId}
            className="space-y-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-provider-sm)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <bdi className="block font-bold break-words">
                  {row.serviceName ?? t("warehouse.stock.unnamed")}
                </bdi>
                <span className="block text-sm">
                  <DealerButton row={row} disabled={dealerFiltered} onDealer={onDealer} />
                </span>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <StockStatusBadge status={status} />
                {!row.isActive && <ActiveBadge isActive={false} />}
              </div>
            </div>
            <dl className="grid grid-cols-3 gap-3">
              <div>
                <dt className="text-xs text-[var(--color-muted)]">
                  {t("warehouse.stock.quantity")}
                </dt>
                <dd className="text-lg">
                  <StockQuantity value={row.quantity} status={status} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">{t("warehouse.stock.price")}</dt>
                <dd className="text-sm font-semibold">
                  <FinanceMoney value={row.price} currency={row.currency} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">{t("warehouse.stock.value")}</dt>
                <dd className="text-sm font-semibold">
                  <FinanceMoney value={row.stockValue} currency={row.currency} />
                </dd>
              </div>
            </dl>
            <p className="text-xs text-[var(--color-muted)]">
              {t("warehouse.stock.updated")}:{" "}
              <time dateTime={updated}>{formatFinanceDate(updated, i18n.language)}</time>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
