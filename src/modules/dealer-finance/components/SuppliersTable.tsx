import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ChevronDown, Eye, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import type { SupplierListItem } from "../types";
import { supplierDisplayName as supplierName } from "../lib/dealerName";
import { supplierPageLink, type SupplierPage } from "../lib/supplierList";
import { FinanceMoney } from "./FinanceMoney";
import {
  SupplierAgingBar,
  SupplierBalance,
  SupplierCommercialRate,
  SupplierOverdueFlag,
  SupplierStatusBadge,
} from "./SupplierFigures";

const ROW_LINKS: readonly SupplierPage[] = ["sales", "payouts", "statement"];

/** Phone numbers are LTR digits inside RTL text. */
export function SupplierPhone({ value }: { value: string | null }) {
  if (!value) return null;
  return (
    <bdi dir="ltr" className="tabular-nums">
      {value}
    </bdi>
  );
}

const HEAD =
  "h-11 px-3 text-[12px] font-semibold tracking-wide text-[var(--color-muted)] align-middle";
const CELL = "px-3 py-3 align-middle text-[14px] text-[var(--color-ink-body)]";
/** Supplier column stays visible while the table scrolls sideways (tablet). */
const STICKY =
  "sticky start-0 z-[1] bg-inherit shadow-[inset_-1px_0_0_var(--color-divider)] rtl:shadow-[inset_1px_0_0_var(--color-divider)]";

function isFromControl(event: MouseEvent) {
  return (event.target as HTMLElement).closest("a, button, [role='menuitem']") !== null;
}

interface SuppliersTableProps {
  rows: SupplierListItem[];
  loading: boolean;
  skeletonRows: number;
  onView: (row: SupplierListItem) => void;
  onEditRate: (row: SupplierListItem) => void;
}

/** Tablet/desktop table (≥768px). Phones use `SuppliersCardList`. */
export function SuppliersTable({
  rows,
  loading,
  skeletonRows,
  onView,
  onEditRate,
}: SuppliersTableProps) {
  const { t, i18n } = useTranslation();

  return (
    <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-[var(--shadow-1)]">
      <Table className="min-w-[62rem]" aria-busy={loading}>
        <caption className="sr-only">{t("dealerFinance.suppliers.table.caption")}</caption>
        <TableHeader>
          <TableRow className="bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-2)]">
            <TableHead scope="col" className={cn(HEAD, STICKY, "min-w-52 text-start")}>
              {t("dealerFinance.suppliers.table.supplier")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-start")}>
              {t("dealerFinance.suppliers.table.status")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-start")}>
              {t("dealerFinance.suppliers.table.rate")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("dealerFinance.suppliers.table.totalPurchases")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("dealerFinance.suppliers.table.totalPaid")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("dealerFinance.suppliers.table.balanceDue")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "min-w-36 text-start")}>
              {t("dealerFinance.suppliers.table.aging")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-start")}>
              {t("dealerFinance.suppliers.table.actions")}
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
                  <TableCell className={CELL}>
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </TableCell>
                  {[0, 1, 2].map((cell) => (
                    <TableCell key={cell} className={CELL}>
                      <Skeleton className="ms-auto h-3.5 w-20 rounded" />
                    </TableCell>
                  ))}
                  <TableCell className={CELL}>
                    <Skeleton className="h-2.5 w-28 rounded-full" />
                  </TableCell>
                  <TableCell className={CELL}>
                    <Skeleton className="h-9 w-24 rounded" />
                  </TableCell>
                </TableRow>
              ))
            : rows.map((row) => {
                const name = supplierName(row, t);
                const overdue = row.unpaidOver90Days > 0;
                return (
                  <TableRow
                    key={row.id}
                    onClick={(event) => {
                      if (!isFromControl(event)) onView(row);
                    }}
                    className={cn(
                      "cursor-pointer border-b border-[color-mix(in_srgb,var(--color-divider)_70%,transparent)]",
                      overdue
                        ? "bg-[color-mix(in_srgb,var(--color-danger-50)_70%,white)] hover:bg-[var(--color-danger-50)]"
                        : "bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)]",
                    )}
                  >
                    <TableCell
                      className={cn(
                        CELL,
                        STICKY,
                        "max-w-72 whitespace-normal",
                        overdue && "border-s-[3px] border-s-[var(--color-danger-500)]",
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <bdi className="block font-bold break-words">{name}</bdi>
                        <span className="block text-xs text-[var(--color-muted)]">
                          <SupplierPhone value={row.phoneNumber} />
                        </span>
                        {row.email && (
                          <span className="hidden truncate text-xs text-[var(--color-muted)] lg:block">
                            <bdi>{row.email}</bdi>
                          </span>
                        )}
                        {overdue && (
                          <span className="block pt-1">
                            <SupplierOverdueFlag />
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className={CELL}>
                      <SupplierStatusBadge isActive={row.isActive} />
                    </TableCell>
                    <TableCell className={CELL}>
                      <div className="flex items-center gap-1">
                        <SupplierCommercialRate rate={row.commercialRate} />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-9 w-9 shrink-0 px-0 text-[var(--color-muted)] hover:text-[var(--color-ink-body)]"
                          aria-label={t(
                            row.commercialRate === null
                              ? "dealerFinance.suppliers.rate.setFor"
                              : "dealerFinance.suppliers.rate.changeFor",
                            { name },
                          )}
                          onClick={() => onEditRate(row)}
                        >
                          <Pencil aria-hidden className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end")}>
                      <FinanceMoney value={row.totalPurchases} currency={row.currency} />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end")}>
                      <FinanceMoney value={row.totalPaid} currency={row.currency} />
                    </TableCell>
                    <TableCell className={cn(CELL, "text-end")}>
                      <SupplierBalance value={row.outstandingBalance} currency={row.currency} />
                    </TableCell>
                    <TableCell className={CELL}>
                      <SupplierAgingBar
                        aging={row}
                        currency={row.currency}
                        className="hidden lg:block"
                        chips
                      />
                      <SupplierAgingBar aging={row} currency={row.currency} className="lg:hidden" />
                    </TableCell>
                    <TableCell className={CELL}>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9"
                          aria-label={t("dealerFinance.suppliers.actions.viewLabel", { name })}
                          onClick={() => onView(row)}
                        >
                          <Eye aria-hidden className="size-4" />
                          {t("dealerFinance.suppliers.actions.view")}
                        </Button>
                        <DropdownMenu dir={i18n.dir()}>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-9 w-9 px-0"
                              aria-label={t("dealerFinance.suppliers.actions.more", { name })}
                            >
                              <ChevronDown aria-hidden className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="bg-[var(--color-surface)]">
                            {ROW_LINKS.map((page) => (
                              <DropdownMenuItem
                                key={page}
                                asChild
                                className="min-h-10 cursor-pointer"
                              >
                                <Link
                                  to={supplierPageLink(row.id, page)}
                                  state={{ dealerName: row.name }}
                                >
                                  {t(`dealerFinance.suppliers.actions.${page}`)}
                                </Link>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
        </TableBody>
      </Table>
    </div>
  );
}
