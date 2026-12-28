import { useCallback, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SlidersHorizontal, X } from "lucide-react";
import { ProviderCard, ProviderSearchBar, ProviderSelect } from "@shared/provider-ui";
import { useSuppliersListQuery } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { StockStatusKey, WarehouseActiveFilter, WarehouseViewState } from "../types";
import { STOCK_STATUS_KEYS } from "../lib/warehouseView";
import { useDebouncedSearch } from "../hooks/useDebouncedSearch";

const ALL = "all";
const DEALER_OPTIONS = 20;

type FilterChange = Partial<Pick<WarehouseViewState, "search" | "dealerId" | "status" | "active">>;

interface WarehouseStockFiltersProps {
  state: WarehouseViewState;
  /** Name of the selected dealer, when known, so the picker can show it. */
  dealerName: string | null;
  onChange: (change: FilterChange) => void;
  onClear: () => void;
}

/**
 * Search (debounced) + dealer picker + status + listing. On phones the pickers
 * move into a bottom sheet behind a "Filters" button; search stays visible.
 */
export function WarehouseStockFilters({
  state,
  dealerName,
  onChange,
  onClear,
}: WarehouseStockFiltersProps) {
  const { t } = useTranslation();
  const uid = useId();
  const [sheetOpen, setSheetOpen] = useState(false);
  const commitSearch = useCallback((search: string) => onChange({ search }), [onChange]);
  const [searchInput, setSearchInput] = useDebouncedSearch(state.search, commitSearch);

  // The dealer picker searches `/suppliers` (name, company or phone) as the admin
  // types. The stock list only covers dealers with a commercial rate.
  const [dealerSearch, setDealerSearch] = useState("");
  const dealersQuery = useSuppliersListQuery({
    search: dealerSearch.trim() || undefined,
    hasCommercialRate: true,
    pageNumber: 1,
    pageSize: DEALER_OPTIONS,
  });
  const dealerOptions = useMemo<ComboboxOption[]>(() => {
    const rows = dealersQuery.data?.items ?? [];
    const options: ComboboxOption[] = rows.map((row) => ({
      value: String(row.id),
      label: row.name ?? t("warehouse.stock.dealerUnnamed"),
      description: row.phoneNumber ?? undefined,
    }));
    if (state.dealerId && !rows.some((row) => row.id === state.dealerId)) {
      options.unshift({
        value: String(state.dealerId),
        label: dealerName ?? t("warehouse.dealerChip.unknown"),
      });
    }
    if (!dealerSearch.trim())
      options.unshift({ value: ALL, label: t("warehouse.filters.dealerAll") });
    return options;
  }, [dealersQuery.data, state.dealerId, dealerName, dealerSearch, t]);

  const statusOptions = [
    { value: ALL, label: t("warehouse.filters.all") },
    ...STOCK_STATUS_KEYS.map((key) => ({ value: key, label: t(`warehouse.status.${key}`) })),
  ];
  const activeOptions = [
    { value: ALL, label: t("warehouse.filters.all") },
    { value: "active", label: t("warehouse.filters.activeOnly") },
    { value: "inactive", label: t("warehouse.filters.inactiveOnly") },
  ];
  const activeSelects =
    Number(state.dealerId !== null) + Number(state.status !== null) + Number(state.active !== null);
  const anyFilter = activeSelects > 0 || Boolean(state.search) || Boolean(searchInput.trim());

  const pickers = (prefix: string) => (
    <>
      <div className="flex min-w-[12rem] flex-1 flex-col gap-1.5 md:max-w-[16rem]">
        <span
          id={`${uid}-${prefix}-dealer`}
          className="text-sm font-medium text-[var(--color-ink-body)]"
        >
          {t("warehouse.filters.dealer")}
        </span>
        <div aria-labelledby={`${uid}-${prefix}-dealer`} role="group">
          <Combobox
            options={dealerOptions}
            value={state.dealerId ? String(state.dealerId) : ALL}
            onValueChange={(value) => onChange({ dealerId: value === ALL ? null : Number(value) })}
            onSearchChange={setDealerSearch}
            placeholder={t("warehouse.filters.dealerAll")}
            searchPlaceholder={t("warehouse.filters.dealerSearch")}
            emptyText={t("warehouse.filters.dealerEmpty")}
            loading={dealersQuery.isFetching && !dealersQuery.data}
            className="bg-[var(--color-surface)]"
          />
        </div>
      </div>
      <div className="min-w-[10rem] flex-1 md:max-w-[12rem]">
        <ProviderSelect
          id={`${uid}-${prefix}-status`}
          label={t("warehouse.filters.status")}
          value={state.status ?? ALL}
          options={statusOptions}
          onValueChange={(value) =>
            onChange({ status: value === ALL ? null : (value as StockStatusKey) })
          }
        />
      </div>
      <div className="min-w-[10rem] flex-1 md:max-w-[12rem]">
        <ProviderSelect
          id={`${uid}-${prefix}-active`}
          label={t("warehouse.filters.active")}
          value={state.active ?? ALL}
          options={activeOptions}
          onValueChange={(value) =>
            onChange({ active: value === ALL ? null : (value as WarehouseActiveFilter) })
          }
        />
      </div>
    </>
  );

  return (
    <ProviderCard role="search" aria-label={t("warehouse.filters.label")} className="p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-[2_1_14rem] flex-col gap-1.5">
          <span className="text-sm font-medium text-[var(--color-ink-body)] max-md:sr-only">
            {t("warehouse.filters.search")}
          </span>
          <ProviderSearchBar
            value={searchInput}
            onChange={setSearchInput}
            placeholder={t("warehouse.filters.searchPlaceholder")}
          />
        </label>

        <div className="hidden flex-[3_1_36rem] flex-wrap items-end gap-3 md:flex">
          {pickers("inline")}
          {anyFilter && (
            <Button type="button" variant="ghost" onClick={onClear}>
              <X aria-hidden className="size-4" />
              {t("warehouse.filters.clear")}
            </Button>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          className="h-[var(--size-input-h)] md:hidden"
          onClick={() => setSheetOpen(true)}
          aria-haspopup="dialog"
        >
          <SlidersHorizontal aria-hidden className="size-4" />
          {t("warehouse.filters.open")}
          {activeSelects > 0 && (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-[var(--color-brand-orange)] text-[11px] font-bold text-white tabular-nums">
              {activeSelects}
            </span>
          )}
        </Button>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="gap-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader>
            <SheetTitle>{t("warehouse.filters.sheetTitle")}</SheetTitle>
            <SheetDescription className="sr-only">{t("warehouse.filters.label")}</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4">{pickers("sheet")}</div>
          <SheetFooter className="flex-row gap-2">
            {anyFilter && (
              <Button
                type="button"
                variant="ghost"
                className="flex-1"
                onClick={() => {
                  onClear();
                  setSheetOpen(false);
                }}
              >
                {t("warehouse.filters.clear")}
              </Button>
            )}
            <SheetClose asChild>
              <Button type="button" className="flex-1">
                {t("warehouse.filters.apply")}
              </Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </ProviderCard>
  );
}
