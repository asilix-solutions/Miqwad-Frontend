import type { KeyboardEvent, MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { SupplierPhone } from "@modules/dealer-finance/components/SuppliersTable";
import { formatFinanceCount } from "@modules/dealer-finance/lib/financeFormat";
import type { WarehouseDealerStock } from "../types";
import { ActiveBadge, AttentionCount } from "./WarehouseBadges";

const HEAD =
  "h-11 px-3 text-[12px] font-semibold tracking-wide text-[var(--color-muted)] align-middle";
const CELL = "px-3 py-3 align-middle text-[14px] text-[var(--color-ink-body)]";
const STICKY =
  "sticky start-0 z-[1] bg-inherit shadow-[inset_-1px_0_0_var(--color-divider)] rtl:shadow-[inset_1px_0_0_var(--color-divider)]";

interface WarehouseDealersListProps {
  rows: WarehouseDealerStock[];
  loading: boolean;
  skeletonRows: number;
  onPick: (row: WarehouseDealerStock) => void;
}

function isFromControl(event: MouseEvent) {
  return (event.target as HTMLElement).closest("a, button") !== null;
}

/** Dealer rows: a table from 768px, one card per dealer below it. */
export function WarehouseDealersList(props: WarehouseDealersListProps) {
  return (
    <>
      <div className="hidden md:block">
        <DealersTable {...props} />
      </div>
      <div className="md:hidden">
        <DealersCards {...props} skeletonRows={4} />
      </div>
    </>
  );
}

function DealersTable({ rows, loading, skeletonRows, onPick }: WarehouseDealersListProps) {
  const { t, i18n } = useTranslation();
  const count = (value: number) => formatFinanceCount(value, i18n.language);
  return (
    <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-[var(--shadow-1)]">
      <Table className="min-w-[56rem]" aria-busy={loading}>
        <caption className="sr-only">{t("warehouse.dealers.caption")}</caption>
        <TableHeader>
          <TableRow className="bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-2)]">
            <TableHead scope="col" className={cn(HEAD, STICKY, "min-w-48 text-start")}>
              {t("warehouse.dealers.dealer")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-start")}>
              {t("warehouse.dealers.active")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("warehouse.dealers.items")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("warehouse.dealers.quantity")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("warehouse.dealers.value")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-center")}>
              {t("warehouse.dealers.low")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-center")}>
              {t("warehouse.dealers.out")}
            </TableHead>
            <TableHead scope="col" className={HEAD}>
              <span className="sr-only">{t("warehouse.dealers.view")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading
            ? Array.from({ length: skeletonRows }, (_, index) => (
                <TableRow key={`skeleton-${index}`} className="bg-[var(--color-surface)]">
                  <TableCell className={cn(CELL, STICKY)}>
                    <Skeleton className="mb-2 h-3.5 w-36 rounded" />
                    <Skeleton className="h-3 w-24 rounded" />
                  </TableCell>
                  <TableCell className={CELL}>
                    <Skeleton className="h-5 w-14 rounded-full" />
                  </TableCell>
                  {[0, 1, 2].map((cell) => (
                    <TableCell key={cell} className={CELL}>
                      <Skeleton className="ms-auto h-3.5 w-16 rounded" />
                    </TableCell>
                  ))}
                  {[0, 1].map((cell) => (
                    <TableCell key={`c-${cell}`} className={CELL}>
                      <Skeleton className="mx-auto h-5 w-8 rounded-full" />
                    </TableCell>
                  ))}
                  <TableCell className={CELL}>
                    <Skeleton className="h-9 w-24 rounded" />
                  </TableCell>
                </TableRow>
              ))
            : rows.map((row) => {
                const name = row.dealerName ?? t("warehouse.dealers.unnamed");
                return (
                  <TableRow
                    key={row.dealerId}
                    onClick={(event) => {
                      if (!isFromControl(event)) onPick(row);
                    }}
                    className="cursor-pointer border-b border-[color-mix(in_srgb,var(--color-divider)_70%,transparent)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)]"
                  >
                    <TableCell className={cn(CELL, STICKY, "max-w-72 whitespace-normal")}>
                      <div className="min-w-0 space-y-0.5">
                        <bdi className="block font-bold break-words">{name}</bdi>
                        <span className="block text-xs text-[var(--color-muted)]">
                          <SupplierPhone value={row.phoneNumber} />
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className={CELL}>
                      <ActiveBadge isActive={row.isActive} />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end tabular-nums")}>
                      {count(row.items)}
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end tabular-nums")}>
                      {count(row.totalQuantity)}
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end font-semibold")}>
                      <FinanceMoney value={row.stockValue} currency={row.currency} />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-center")}>
                      <AttentionCount value={row.lowStockItems} tone="warning" />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-center")}>
                      <AttentionCount value={row.outOfStockItems} tone="danger" />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end")}>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9"
                        aria-label={t("warehouse.dealers.viewLabel", { name })}
                        onClick={() => onPick(row)}
                      >
                        {t("warehouse.dealers.view")}
                        <ChevronLeft aria-hidden className="size-4 ltr:rotate-180" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
        </TableBody>
      </Table>
    </div>
  );
}

function DealersCards({ rows, loading, skeletonRows, onPick }: WarehouseDealersListProps) {
  const { t, i18n } = useTranslation();
  const count = (value: number) => formatFinanceCount(value, i18n.language);

  if (loading) {
    return (
      <ul className="space-y-3" aria-busy>
        {Array.from({ length: skeletonRows }, (_, index) => (
          <li
            key={index}
            className="space-y-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-provider-sm)]"
          >
            <Skeleton className="h-4 w-40 rounded" />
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

  const onKey = (event: KeyboardEvent, row: WarehouseDealerStock) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onPick(row);
    }
  };

  return (
    <ul className="space-y-3" aria-label={t("warehouse.dealers.caption")}>
      {rows.map((row) => {
        const name = row.dealerName ?? t("warehouse.dealers.unnamed");
        return (
          <li key={row.dealerId}>
            <div
              role="button"
              tabIndex={0}
              aria-label={t("warehouse.dealers.viewLabel", { name })}
              onClick={() => onPick(row)}
              onKeyDown={(event) => onKey(event, row)}
              className="block space-y-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4 text-start shadow-[var(--shadow-provider-sm)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40 active:bg-[var(--color-surface-2)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <bdi className="block font-bold break-words">{name}</bdi>
                  <span className="block text-xs text-[var(--color-muted)]">
                    <SupplierPhone value={row.phoneNumber} />
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ActiveBadge isActive={row.isActive} />
                  <ChevronLeft
                    aria-hidden
                    className="size-4 text-[var(--color-muted)] ltr:rotate-180"
                  />
                </div>
              </div>
              <dl className="grid grid-cols-3 gap-3">
                <div>
                  <dt className="text-xs text-[var(--color-muted)]">
                    {t("warehouse.dealers.items")}
                  </dt>
                  <dd className="font-semibold tabular-nums">{count(row.items)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--color-muted)]">
                    {t("warehouse.dealers.quantity")}
                  </dt>
                  <dd className="font-semibold tabular-nums">{count(row.totalQuantity)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--color-muted)]">
                    {t("warehouse.dealers.value")}
                  </dt>
                  <dd className="text-sm font-semibold">
                    <FinanceMoney value={row.stockValue} currency={row.currency} />
                  </dd>
                </div>
              </dl>
              {(row.lowStockItems > 0 || row.outOfStockItems > 0) && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-muted)]">
                  <span className="flex items-center gap-1.5">
                    {t("warehouse.dealers.low")}
                    <AttentionCount value={row.lowStockItems} tone="warning" />
                  </span>
                  <span className="flex items-center gap-1.5">
                    {t("warehouse.dealers.out")}
                    <AttentionCount value={row.outOfStockItems} tone="danger" />
                  </span>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
