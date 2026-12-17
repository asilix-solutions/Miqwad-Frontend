/**
 * Admin "المخزون" (Inventory, route `/admin/inventory`). Read-only view of dealers' stock from
 * `/api/warehouse`: summary, a Stock tab (one row per provider-service, lowest
 * quantity first) and a By-dealer tab. The low-stock threshold, tab, filters and
 * pages all live in the URL, so a view can be shared and survives a reload.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Package, PackageSearch, SearchX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@shared/components/feedback/EmptyState";
import { ProviderCard, ProviderSearchBar, ProviderTabs } from "@shared/provider-ui";
import { cn } from "@shared/lib/utils";
import { SuppliersPagination } from "@modules/dealer-finance/components/SuppliersPagination";
import type { StockStatusKey, WarehouseTab, WarehouseViewState } from "../types";
import {
  hasStockFilters,
  readWarehouseState,
  toDealersParams,
  toStockParams,
  toSummaryParams,
  writeWarehouseState,
} from "../lib/warehouseView";
import {
  useWarehouseDealersQuery,
  useWarehouseStockQuery,
  useWarehouseSummaryQuery,
} from "../hooks/useWarehouseQueries";
import { useDebouncedSearch } from "../hooks/useDebouncedSearch";
import { WarehouseSummary } from "../components/WarehouseSummary";
import { WarehouseThresholdInput } from "../components/WarehouseThresholdInput";
import { WarehouseStockFilters } from "../components/WarehouseStockFilters";
import { WarehouseStockList } from "../components/WarehouseStockList";
import { WarehouseDealersList } from "../components/WarehouseDealersList";
import { WarehouseErrorPanel } from "../components/WarehouseErrorPanel";

const TABS: readonly WarehouseTab[] = ["stock", "dealers"];
const NO_STOCK_FILTERS = { search: "", status: null, active: null } as const;

export function AdminWarehousePage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = useMemo(() => readWarehouseState(searchParams), [searchParams]);
  const listTop = useRef<HTMLDivElement>(null);

  const update = useCallback(
    (change: Partial<WarehouseViewState>, options?: { replace?: boolean }) => {
      setSearchParams((current) => writeWarehouseState(current, change), options);
    },
    [setSearchParams],
  );

  const summary = useWarehouseSummaryQuery(toSummaryParams(state));
  const stock = useWarehouseStockQuery(toStockParams(state), state.tab === "stock");
  const dealers = useWarehouseDealersQuery(toDealersParams(state), state.tab === "dealers");

  // Name for the dealer chip: picked from a row this session, else read from the filtered rows.
  const [pickedDealer, setPickedDealer] = useState<{ id: number; name: string | null } | null>(
    null,
  );
  const dealerName = useMemo(() => {
    if (state.dealerId === null) return null;
    if (pickedDealer?.id === state.dealerId && pickedDealer.name) return pickedDealer.name;
    return stock.data?.items.find((row) => row.dealerId === state.dealerId)?.dealerName ?? null;
  }, [state.dealerId, pickedDealer, stock.data]);

  const scrollToList = () =>
    listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const pickDealer = (id: number, name: string | null) => {
    setPickedDealer({ id, name });
    // A new history entry, so Back returns to the dealers list.
    update({ tab: "stock", dealerId: id, ...NO_STOCK_FILTERS });
    scrollToList();
  };
  const pickStatus = (status: StockStatusKey | null) => {
    update({ tab: "stock", status });
  };
  const onThreshold = useCallback(
    (threshold: number) => update({ threshold }, { replace: true }),
    [update],
  );
  const onStockFilter = useCallback(
    (change: Partial<Pick<WarehouseViewState, "search" | "dealerId" | "status" | "active">>) =>
      update(change, { replace: "search" in change }),
    [update],
  );
  const clearStockFilters = () => update({ ...NO_STOCK_FILTERS, dealerId: null });
  const commitDealerSearch = useCallback(
    (dealerSearch: string) => update({ dealerSearch }, { replace: true }),
    [update],
  );
  const [dealerSearchInput, setDealerSearchInput] = useDebouncedSearch(
    state.dealerSearch,
    commitDealerSearch,
  );

  // A shared link past the last page lands on the last page.
  useEffect(() => {
    const last = Math.max(1, stock.data?.totalPages ?? 1);
    if (stock.data && state.page > last) update({ page: last }, { replace: true });
  }, [stock.data, state.page, update]);
  useEffect(() => {
    const last = Math.max(1, dealers.data?.totalPages ?? 1);
    if (dealers.data && state.dealerPage > last) update({ dealerPage: last }, { replace: true });
  }, [dealers.data, state.dealerPage, update]);

  const stockRows = stock.data?.items ?? [];
  const stockEmpty =
    !stock.isPending &&
    !stock.isError &&
    stockRows.length === 0 &&
    (stock.data?.totalCount ?? 0) === 0;
  const stockFiltered = hasStockFilters(state) || state.dealerId !== null;

  const dealerRows = dealers.data?.items ?? [];
  const dealersEmpty =
    !dealers.isPending &&
    !dealers.isError &&
    dealerRows.length === 0 &&
    (dealers.data?.totalCount ?? 0) === 0;

  return (
    <div dir={i18n.dir()} className="min-w-0 space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <Package aria-hidden className="mt-1 size-6 shrink-0 text-[var(--color-brand-blue)]" />
          <div>
            <h1 className="text-xl font-bold">{t("warehouse.title")}</h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">{t("warehouse.subtitle")}</p>
          </div>
        </div>
        <WarehouseThresholdInput value={state.threshold} onCommit={onThreshold} />
      </header>

      {state.dealerId !== null && (
        <div className="flex">
          <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--color-brand-blue)]/25 bg-[var(--color-surface)] ps-3 pe-1 text-sm font-medium text-[var(--color-brand-blue)] shadow-[var(--shadow-1)]">
            <bdi className="truncate py-1.5">
              {t("warehouse.dealerChip.label", {
                name: dealerName ?? t("warehouse.dealerChip.unknown"),
              })}
            </bdi>
            <button
              type="button"
              onClick={() => update({ dealerId: null })}
              aria-label={t("warehouse.dealerChip.clear", {
                name: dealerName ?? t("warehouse.dealerChip.unknown"),
              })}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full outline-none hover:bg-[var(--color-surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40"
            >
              <X aria-hidden className="size-4" />
            </button>
          </span>
        </div>
      )}

      <WarehouseSummary
        summary={summary.data}
        loading={summary.isPending}
        refreshing={summary.isPlaceholderData}
        error={summary.error}
        onRetry={() => void summary.refetch()}
        activeStatus={state.status}
        onStatus={pickStatus}
      />

      <div ref={listTop} className="scroll-mt-20">
        <nav aria-label={t("warehouse.tabs.label")}>
          <ProviderTabs
            tabs={TABS.map((value) => ({ value, label: t(`warehouse.tabs.${value}`) }))}
            value={state.tab}
            onChange={(next) => update({ tab: next as WarehouseTab }, { replace: true })}
          />
        </nav>
      </div>

      {state.tab === "stock" ? (
        <div className="space-y-4">
          <WarehouseStockFilters
            state={state}
            dealerName={dealerName}
            onChange={onStockFilter}
            onClear={clearStockFilters}
          />
          {stock.isError && !stock.data ? (
            <WarehouseErrorPanel error={stock.error} onRetry={() => void stock.refetch()} />
          ) : stockEmpty ? (
            stockFiltered ? (
              <EmptyState
                icon={<SearchX className="text-ink-500 h-6 w-6" aria-hidden />}
                title={t("warehouse.empty.filteredTitle")}
                description={t("warehouse.empty.filteredHint")}
                action={
                  <Button type="button" variant="outline" onClick={clearStockFilters}>
                    {t("warehouse.filters.clear")}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<PackageSearch className="text-ink-500 h-6 w-6" aria-hidden />}
                title={t("warehouse.empty.title")}
                description={t("warehouse.empty.hint")}
              />
            )
          ) : (
            <section
              aria-label={t("warehouse.stock.caption")}
              aria-busy={stock.isFetching}
              className={cn(
                "space-y-4 transition-opacity",
                stock.isPlaceholderData && "opacity-60",
              )}
            >
              <WarehouseStockList
                rows={stockRows}
                loading={stock.isPending}
                skeletonRows={Math.min(state.pageSize, 8)}
                dealerFiltered={state.dealerId !== null}
                onDealer={(row) => pickDealer(row.dealerId, row.dealerName)}
              />
              {stock.data && (
                <SuppliersPagination
                  page={stock.data.pageNumber}
                  pageSize={state.pageSize}
                  totalPages={stock.data.totalPages}
                  totalCount={stock.data.totalCount}
                  itemsOnPage={stockRows.length}
                  busy={stock.isFetching}
                  onPage={(page) => {
                    update({ page });
                    scrollToList();
                  }}
                  onPageSize={(pageSize) => update({ pageSize })}
                />
              )}
              <p className="text-xs text-[var(--color-muted)]">{t("warehouse.stock.sortNote")}</p>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <ProviderCard
            role="search"
            aria-label={t("warehouse.dealers.searchLabel")}
            className="p-4"
          >
            <label className="flex max-w-xl flex-col gap-1.5">
              <span className="text-sm font-medium text-[var(--color-ink-body)] max-md:sr-only">
                {t("warehouse.dealers.searchLabel")}
              </span>
              <ProviderSearchBar
                value={dealerSearchInput}
                onChange={setDealerSearchInput}
                placeholder={t("warehouse.dealers.searchPlaceholder")}
              />
            </label>
          </ProviderCard>
          {dealers.isError && !dealers.data ? (
            <WarehouseErrorPanel error={dealers.error} onRetry={() => void dealers.refetch()} />
          ) : dealersEmpty ? (
            <EmptyState
              icon={
                state.dealerSearch ? (
                  <SearchX className="text-ink-500 h-6 w-6" aria-hidden />
                ) : (
                  <PackageSearch className="text-ink-500 h-6 w-6" aria-hidden />
                )
              }
              title={
                state.dealerSearch
                  ? t("warehouse.empty.filteredTitle")
                  : t("warehouse.empty.dealersTitle")
              }
              description={
                state.dealerSearch
                  ? t("warehouse.empty.dealersFilteredHint")
                  : t("warehouse.empty.dealersHint")
              }
            />
          ) : (
            <section
              aria-label={t("warehouse.dealers.caption")}
              aria-busy={dealers.isFetching}
              className={cn(
                "space-y-4 transition-opacity",
                dealers.isPlaceholderData && "opacity-60",
              )}
            >
              <WarehouseDealersList
                rows={dealerRows}
                loading={dealers.isPending}
                skeletonRows={Math.min(state.dealerPageSize, 8)}
                onPick={(row) => pickDealer(row.dealerId, row.dealerName)}
              />
              {dealers.data && (
                <SuppliersPagination
                  page={dealers.data.pageNumber}
                  pageSize={state.dealerPageSize}
                  totalPages={dealers.data.totalPages}
                  totalCount={dealers.data.totalCount}
                  itemsOnPage={dealerRows.length}
                  busy={dealers.isFetching}
                  onPage={(dealerPage) => {
                    update({ dealerPage });
                    scrollToList();
                  }}
                  onPageSize={(dealerPageSize) => update({ dealerPageSize })}
                />
              )}
              <p className="text-xs text-[var(--color-muted)]">{t("warehouse.dealers.rowHint")}</p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
