import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { SearchX, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { EmptyState } from "@shared/components/feedback/EmptyState";
import { AppError } from "@shared/types/api";
import { cn } from "@shared/lib/utils";
import type { SupplierListItem, SuppliersListState } from "../types";
import { useSuppliersListQuery } from "../hooks/useSuppliersQueries";
import {
  SUPPLIER_URL,
  hasSupplierFilters,
  readSuppliersState,
  toSuppliersQuery,
  writeSuppliersState,
} from "../lib/supplierList";
import { supplierDisplayName } from "../lib/dealerName";
import { CommercialRateEditor } from "./CommercialRateEditor";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { SupplierDetailsSheet } from "./SupplierDetailsSheet";
import { SuppliersCardList } from "./SuppliersCardList";
import { SuppliersFilters } from "./SuppliersFilters";
import { SuppliersPagination } from "./SuppliersPagination";
import { SuppliersSummaryCards } from "./SuppliersSummaryCards";
import { SuppliersTable } from "./SuppliersTable";

/** History entries pushed by opening the drawer carry this, so closing can go back. */
const DRAWER_STATE = { supplierDrawer: true } as const;

function openedFromList(state: unknown): boolean {
  return typeof state === "object" && state !== null && "supplierDrawer" in state;
}

function parseSupplierId(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Admin Suppliers index (الموردين). Read-only except the Miqwad percentage,
 * which opens `CommercialRateEditor` from a row, a card or the drawer. Summary cards and the list load
 * in parallel; filters, page and page size live in the URL; a row opens the
 * details drawer (`?supplier=<id>`), which links to the existing per-dealer
 * finance workspace for sales, transactions, payouts and statement.
 */
export function SuppliersPanel() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = useMemo(() => readSuppliersState(searchParams), [searchParams]);
  const supplierId = parseSupplierId(searchParams.get(SUPPLIER_URL.supplier));
  const filtered = hasSupplierFilters(state);

  const query = useSuppliersListQuery(toSuppliersQuery(state));
  const data = query.data;
  const rows = data?.items ?? [];
  const loading = query.isPending;
  const forbidden = query.error instanceof AppError && query.error.status === 403;

  const update = useCallback(
    (change: Partial<SuppliersListState>, options?: { replace?: boolean }) => {
      setSearchParams((current) => writeSuppliersState(current, change), options);
    },
    [setSearchParams],
  );
  // Typing is debounced and replaces the entry, so Back does not replay keystrokes.
  const onFilterChange = useCallback(
    (change: Partial<Pick<SuppliersListState, "search" | "status" | "balance" | "rate">>) =>
      update(change, { replace: "search" in change }),
    [update],
  );
  const clearFilters = () => update({ search: "", status: null, balance: null, rate: null });
  // The summary count matches `hasCommercialRate=false` only with no other
  // filters (backend contract), so the card resets them to show that exact set.
  const showWithoutRate = () => update({ search: "", status: null, balance: null, rate: "notset" });
  const showsExactlyWithoutRate =
    state.rate === "notset" && !state.search && state.status === null && state.balance === null;
  const [rateEditor, setRateEditor] = useState<{ id: number; name: string } | null>(null);
  const editRate = (row: SupplierListItem) =>
    setRateEditor({ id: row.id, name: supplierDisplayName(row, t) });

  // A shared link past the last page (e.g. after suppliers were removed) lands on the last page.
  useEffect(() => {
    const lastPage = Math.max(1, data?.totalPages ?? 1);
    if (data && state.page > lastPage) update({ page: lastPage }, { replace: true });
  }, [data, state.page, update]);

  const openDetails = (row: SupplierListItem) => {
    const next = new URLSearchParams(searchParams);
    next.set(SUPPLIER_URL.supplier, String(row.id));
    setSearchParams(next, { state: DRAWER_STATE });
  };
  const closeDetails = () => {
    if (openedFromList(location.state)) {
      navigate(-1);
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete(SUPPLIER_URL.supplier);
    setSearchParams(next, { replace: true });
  };
  const fallbackName = rows.find((row) => row.id === supplierId)?.name ?? null;

  const showEmpty =
    !loading && !query.isError && rows.length === 0 && (data?.totalCount ?? 0) === 0;

  return (
    <TooltipProvider delayDuration={150}>
      <div className="min-w-0 space-y-5">
        <header className="flex items-start gap-3">
          <Store aria-hidden className="mt-1 size-6 shrink-0 text-[var(--color-brand-blue)]" />
          <div>
            <h1 className="text-xl font-bold">{t("dealerFinance.suppliers.title")}</h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {t("dealerFinance.suppliers.subtitle")}
            </p>
          </div>
        </header>

        <SuppliersSummaryCards
          rateFilterOn={showsExactlyWithoutRate}
          onShowWithoutRate={showWithoutRate}
        />

        <SuppliersFilters state={state} onChange={onFilterChange} onClear={clearFilters} />

        {query.isError ? (
          <FinanceErrorPanel
            error={query.error}
            onRetry={forbidden ? undefined : () => void query.refetch()}
          />
        ) : showEmpty ? (
          filtered ? (
            <EmptyState
              icon={<SearchX className="text-ink-500 h-6 w-6" aria-hidden />}
              title={t("dealerFinance.suppliers.empty.filteredTitle")}
              description={t("dealerFinance.suppliers.empty.filteredHint")}
              action={
                <Button type="button" variant="outline" onClick={clearFilters}>
                  {t("dealerFinance.suppliers.filters.clear")}
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Store className="text-ink-500 h-6 w-6" aria-hidden />}
              title={t("dealerFinance.suppliers.empty.title")}
              description={t("dealerFinance.suppliers.empty.hint")}
            />
          )
        ) : (
          <section
            aria-label={t("dealerFinance.suppliers.table.caption")}
            aria-busy={query.isFetching}
            className={cn("space-y-4 transition-opacity", query.isPlaceholderData && "opacity-60")}
          >
            <div className="hidden md:block">
              <SuppliersTable
                rows={rows}
                loading={loading}
                skeletonRows={Math.min(state.pageSize, 8)}
                onView={openDetails}
                onEditRate={editRate}
              />
            </div>
            <div className="md:hidden">
              <SuppliersCardList
                rows={rows}
                loading={loading}
                skeletonRows={4}
                onView={openDetails}
                onEditRate={editRate}
              />
            </div>
            {data && (
              <SuppliersPagination
                page={data.pageNumber}
                pageSize={state.pageSize}
                totalPages={data.totalPages}
                totalCount={data.totalCount}
                itemsOnPage={rows.length}
                busy={query.isFetching}
                onPage={(page) => {
                  update({ page });
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onPageSize={(pageSize) => update({ pageSize })}
              />
            )}
            <p className="text-xs text-[var(--color-muted)]">
              {t("dealerFinance.suppliers.allTimeNote")}
            </p>
          </section>
        )}

        <SupplierDetailsSheet
          supplierId={supplierId}
          fallbackName={fallbackName}
          onClose={closeDetails}
        />

        {rateEditor && (
          <CommercialRateEditor
            dealerId={rateEditor.id}
            dealerName={rateEditor.name}
            onClose={() => setRateEditor(null)}
          />
        )}
      </div>
    </TooltipProvider>
  );
}
