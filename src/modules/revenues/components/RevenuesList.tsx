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
import { ProviderCard } from "@shared/provider-ui";
import { cn } from "@shared/lib/utils";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import type { IncomeRow } from "../types";
import { incomeCategoryKey } from "../lib/revenuesView";

const HEAD =
  "h-11 px-3 text-[12px] font-semibold tracking-wide text-[var(--color-muted)] align-middle";
const CELL = "px-3 py-3 align-middle text-[14px] text-[var(--color-ink-body)]";

interface RevenuesListProps {
  rows: IncomeRow[];
  loading: boolean;
}

/** One row per income category: a table from 768px, cards below it. */
export function RevenuesList(props: RevenuesListProps) {
  return (
    <>
      <div className="hidden md:block">
        <RevenuesTable {...props} />
      </div>
      <div className="md:hidden">
        <RevenuesCards {...props} />
      </div>
    </>
  );
}

function RevenuesTable({ rows, loading }: RevenuesListProps) {
  const { t } = useTranslation();
  return (
    <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-[var(--shadow-1)]">
      <Table aria-busy={loading}>
        <caption className="sr-only">{t("superAdmin.revenues.caption")}</caption>
        <TableHeader>
          <TableRow className="bg-[var(--color-surface-2)] hover:bg-[var(--color-surface-2)]">
            <TableHead scope="col" className={cn(HEAD, "text-start")}>
              {t("superAdmin.revenues.columns.category")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("superAdmin.revenues.columns.amount")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("superAdmin.revenues.columns.discount")}
            </TableHead>
            <TableHead scope="col" className={cn(HEAD, "text-end")}>
              {t("superAdmin.revenues.columns.netProfit")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading
            ? Array.from({ length: 4 }, (_, index) => (
                <TableRow
                  key={`skeleton-${index}`}
                  className="border-b border-[color-mix(in_srgb,var(--color-divider)_70%,transparent)]"
                >
                  <TableCell className={CELL}>
                    <Skeleton className="h-3.5 w-52 rounded" />
                  </TableCell>
                  {[0, 1, 2].map((cell) => (
                    <TableCell key={cell} className={CELL}>
                      <Skeleton className="ms-auto h-3.5 w-20 rounded" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : rows.map((row) => (
                <TableRow
                  key={row.id}
                  className="border-b border-[color-mix(in_srgb,var(--color-divider)_70%,transparent)]"
                >
                  <TableCell className={cn(CELL, "min-w-56 whitespace-normal")}>
                    <CategoryName row={row} />
                  </TableCell>
                  <TableCell className={cn(CELL, "text-end")}>
                    <FinanceMoney value={row.amount} />
                  </TableCell>
                  <TableCell className={cn(CELL, "text-end")}>
                    <FinanceMoney
                      value={row.discount}
                      className={row.discount === 0 ? "text-[var(--color-muted)]" : undefined}
                    />
                  </TableCell>
                  <TableCell className={cn(CELL, "text-end")}>
                    <FinanceMoney value={row.netProfit} className="font-bold" />
                  </TableCell>
                </TableRow>
              ))}
        </TableBody>
      </Table>
    </div>
  );
}

function RevenuesCards({ rows, loading }: RevenuesListProps) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <div className="space-y-3" aria-hidden>
        {[0, 1, 2, 3].map((card) => (
          <ProviderCard key={card} className="space-y-3 p-4">
            <Skeleton className="h-4 w-3/4 rounded" />
            <Skeleton className="h-4 w-1/2 rounded" />
          </ProviderCard>
        ))}
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.id}>
          <ProviderCard className="space-y-3 p-4">
            <CategoryName row={row} />
            <dl className="space-y-1.5 text-sm">
              <CardFigure label={t("superAdmin.revenues.columns.amount")} value={row.amount} />
              <CardFigure label={t("superAdmin.revenues.columns.discount")} value={row.discount} />
              <CardFigure
                label={t("superAdmin.revenues.columns.netProfit")}
                value={row.netProfit}
                strong
              />
            </dl>
          </ProviderCard>
        </li>
      ))}
    </ul>
  );
}

function CardFigure({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3",
        strong && "border-t border-[var(--color-divider)] pt-2 font-bold",
      )}
    >
      <dt className={cn(!strong && "text-[var(--color-muted)]")}>{label}</dt>
      <dd>
        <FinanceMoney value={value} />
      </dd>
    </div>
  );
}

/**
 * Category name and what it is made of. The server's own note is used only for
 * a category this build does not know.
 */
function CategoryName({ row }: { row: IncomeRow }) {
  const { t } = useTranslation();
  const key = incomeCategoryKey(row.id);
  if (key === null) {
    return (
      <bdi className="font-bold">
        {row.note ?? t("superAdmin.revenues.category.unknown", { id: row.id })}
      </bdi>
    );
  }
  return (
    <div className="min-w-0 space-y-0.5">
      <span className="block font-bold">{t(`superAdmin.revenues.category.${key}`)}</span>
      <span className="block text-xs text-[var(--color-muted)]">
        {t(`superAdmin.revenues.category.${key}Hint`)}
      </span>
    </div>
  );
}
