import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProviderSelect } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@shared/lib/utils";
import { SUPPLIER_PAGE_SIZES } from "../api/suppliersApi";
import { formatFinanceCount } from "../lib/financeFormat";
import { pageBounds, pageWindow } from "../lib/supplierList";

interface SuppliersPaginationProps {
  page: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
  itemsOnPage: number;
  busy: boolean;
  onPage: (page: number) => void;
  onPageSize: (pageSize: number) => void;
}

/**
 * "Showing X–Y of N", page size, and page numbers with prev/next. On phones the
 * numbers collapse to "Page p of n" between prev/next.
 */
export function SuppliersPagination({
  page,
  pageSize,
  totalPages,
  totalCount,
  itemsOnPage,
  busy,
  onPage,
  onPageSize,
}: SuppliersPaginationProps) {
  const { t, i18n } = useTranslation();
  const uid = useId();
  const count = (value: number) => formatFinanceCount(value, i18n.language);
  const { from, to } = pageBounds(page, pageSize, totalCount, itemsOnPage);
  const pages = Math.max(1, totalPages);

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-wrap items-center justify-between gap-3 md:justify-start">
        <p role="status" className="text-sm text-[var(--color-muted)]">
          <bdi>
            {t("dealerFinance.suppliers.results", {
              from: count(from),
              to: count(to),
              total: count(totalCount),
            })}
          </bdi>
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor={`${uid}-size`} className="text-sm text-[var(--color-muted)]">
            {t("dealerFinance.suppliers.pagination.pageSize")}
          </label>
          <div className="w-24 [&>div]:gap-0">
            <ProviderSelect
              id={`${uid}-size`}
              value={String(pageSize)}
              options={SUPPLIER_PAGE_SIZES.map((size) => ({
                value: String(size),
                label: count(size),
              }))}
              onValueChange={(value) => onPageSize(Number(value))}
            />
          </div>
        </div>
      </div>

      {pages > 1 && (
        <nav aria-label={t("dealerFinance.suppliers.pagination.label")}>
          <ul className="flex items-center justify-between gap-1 md:justify-end">
            <li>
              <Button
                type="button"
                variant="outline"
                className="h-11 min-w-11 px-3"
                disabled={busy || page <= 1}
                onClick={() => onPage(page - 1)}
              >
                <ChevronRight aria-hidden className="size-4 ltr:rotate-180" />
                <span>{t("dealerFinance.suppliers.pagination.previous")}</span>
              </Button>
            </li>
            <li className="px-2 text-sm md:hidden">
              <bdi>
                {t("dealerFinance.suppliers.pagination.pageOf", {
                  page: count(page),
                  total: count(pages),
                })}
              </bdi>
            </li>
            {pageWindow(page, pages).map((value, index) =>
              value === null ? (
                <li
                  key={`gap-${index}`}
                  aria-hidden
                  className="hidden px-1 text-[var(--color-muted)] md:block"
                >
                  …
                </li>
              ) : (
                <li key={value} className="hidden md:block">
                  <Button
                    type="button"
                    variant={value === page ? "secondary" : "ghost"}
                    className={cn(
                      "h-11 min-w-11 px-2 tabular-nums",
                      value === page && "pointer-events-none",
                    )}
                    aria-current={value === page ? "page" : undefined}
                    aria-label={t("dealerFinance.suppliers.pagination.page", {
                      page: count(value),
                    })}
                    disabled={busy && value !== page}
                    onClick={() => onPage(value)}
                  >
                    {count(value)}
                  </Button>
                </li>
              ),
            )}
            <li>
              <Button
                type="button"
                variant="outline"
                className="h-11 min-w-11 px-3"
                disabled={busy || page >= pages}
                onClick={() => onPage(page + 1)}
              >
                <span>{t("dealerFinance.suppliers.pagination.next")}</span>
                <ChevronLeft aria-hidden className="size-4 ltr:rotate-180" />
              </Button>
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
