import { useTranslation } from "react-i18next";
import { ChevronLeft, MoreVertical, Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import type { SupplierListItem } from "../types";
import { FinanceMoney } from "./FinanceMoney";
import { SupplierCommercialRate, SupplierStatusBadge } from "./SupplierFigures";
import { supplierDisplayName as supplierName } from "../lib/dealerName";
import { SupplierPhone } from "./SuppliersTable";

interface SuppliersCardListProps {
  rows: SupplierListItem[];
  loading: boolean;
  skeletonRows: number;
  onView: (row: SupplierListItem) => void;
  onEditRate: (row: SupplierListItem) => void;
}

/** Phone layout (<768px): one card per supplier instead of the table. */
export function SuppliersCardList({
  rows,
  loading,
  skeletonRows,
  onView,
  onEditRate,
}: SuppliersCardListProps) {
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
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className="h-9 rounded" />
              <Skeleton className="h-9 rounded" />
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="space-y-3" aria-label={t("dealerFinance.suppliers.table.caption")}>
      {rows.map((row) => {
        const name = supplierName(row, t);
        return (
          <li
            key={row.id}
            className="space-y-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-provider-sm)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <bdi className="block font-bold break-words">{name}</bdi>
                <span className="block text-xs text-[var(--color-muted)]">
                  <SupplierPhone value={row.phoneNumber} />
                </span>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <SupplierStatusBadge isActive={row.isActive} />
                <span className="flex items-center gap-1 text-xs text-[var(--color-muted)]">
                  <span className="sr-only">{t("dealerFinance.suppliers.table.rate")}:</span>
                  <SupplierCommercialRate rate={row.commercialRate} />
                </span>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-[var(--color-muted)]">
                  {t("dealerFinance.suppliers.table.totalPurchases")}
                </dt>
                <dd className="font-semibold">
                  <FinanceMoney value={row.totalPurchases} currency={row.currency} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">
                  {t("dealerFinance.suppliers.table.totalPaid")}
                </dt>
                <dd className="font-semibold">
                  <FinanceMoney value={row.totalPaid} currency={row.currency} />
                </dd>
              </div>
            </dl>
            <div className="flex items-center justify-end gap-3">
              <div className="flex items-center gap-1">
                <DropdownMenu dir={i18n.dir()}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 w-11 px-0"
                      aria-label={t("dealerFinance.suppliers.actions.more", { name })}
                    >
                      <MoreVertical aria-hidden className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="bg-[var(--color-surface)]">
                    <DropdownMenuItem
                      className="min-h-11 cursor-pointer"
                      onSelect={() => onEditRate(row)}
                    >
                      <Percent aria-hidden className="size-4" />
                      {t(
                        row.commercialRate === null
                          ? "dealerFinance.suppliers.rate.set"
                          : "dealerFinance.suppliers.rate.change",
                      )}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 min-w-24"
                  aria-label={t("dealerFinance.suppliers.actions.viewLabel", { name })}
                  onClick={() => onView(row)}
                >
                  {t("dealerFinance.suppliers.actions.view")}
                  <ChevronLeft aria-hidden className="size-4 ltr:rotate-180" />
                </Button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
