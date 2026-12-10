import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SlidersHorizontal, X } from "lucide-react";
import { ProviderCard, ProviderSearchBar, ProviderSelect } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SUPPLIER_SEARCH_MAX } from "../api/suppliersApi";
import type {
  SupplierBalanceFilter,
  SupplierRateFilter,
  SupplierStatusFilter,
  SuppliersListState,
} from "../types";

export const SUPPLIER_SEARCH_DEBOUNCE_MS = 400;
const ALL = "all";

type FilterChange = Partial<Pick<SuppliersListState, "search" | "status" | "balance" | "rate">>;

interface SuppliersFiltersProps {
  state: SuppliersListState;
  onChange: (change: FilterChange) => void;
  onClear: () => void;
}

/**
 * Search (debounced) + status + balance + Miqwad percentage. On phones the
 * selects move into a bottom sheet behind a "Filters" button; search stays visible.
 */
export function SuppliersFilters({ state, onChange, onClear }: SuppliersFiltersProps) {
  const { t } = useTranslation();
  const uid = useId();
  const [searchInput, setSearchInput] = useState(state.search);
  const [sheetOpen, setSheetOpen] = useState(false);
  const lastCommitted = useRef(state.search);

  // URL → input (back/forward, "Clear filters", shared links).
  useEffect(() => {
    if (state.search !== lastCommitted.current) {
      lastCommitted.current = state.search;
      setSearchInput(state.search);
    }
  }, [state.search]);

  // Input → URL, ~400 ms after the last keystroke.
  useEffect(() => {
    const next = searchInput.trim();
    if (next === lastCommitted.current) return;
    const timer = window.setTimeout(() => {
      lastCommitted.current = next;
      onChange({ search: next });
    }, SUPPLIER_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, onChange]);

  const statusOptions = [
    { value: ALL, label: t("dealerFinance.suppliers.filters.all") },
    { value: "active", label: t("dealerFinance.suppliers.filters.active") },
    { value: "inactive", label: t("dealerFinance.suppliers.filters.inactive") },
  ];
  const balanceOptions = [
    { value: ALL, label: t("dealerFinance.suppliers.filters.all") },
    { value: "due", label: t("dealerFinance.suppliers.filters.withBalance") },
    { value: "settled", label: t("dealerFinance.suppliers.filters.settled") },
  ];
  const rateOptions = [
    { value: ALL, label: t("dealerFinance.suppliers.filters.all") },
    { value: "set", label: t("dealerFinance.suppliers.filters.rateSet") },
    { value: "notset", label: t("dealerFinance.suppliers.filters.rateNotSet") },
  ];
  const activeSelects =
    Number(state.status !== null) + Number(state.balance !== null) + Number(state.rate !== null);
  const anyFilter = activeSelects > 0 || Boolean(state.search) || Boolean(searchInput.trim());

  const selects = (prefix: string) => (
    <>
      <div className="min-w-[10rem] flex-1 md:max-w-[13rem]">
        <ProviderSelect
          id={`${uid}-${prefix}-status`}
          label={t("dealerFinance.suppliers.filters.status")}
          value={state.status ?? ALL}
          options={statusOptions}
          onValueChange={(value) =>
            onChange({ status: value === ALL ? null : (value as SupplierStatusFilter) })
          }
        />
      </div>
      <div className="min-w-[10rem] flex-1 md:max-w-[13rem]">
        <ProviderSelect
          id={`${uid}-${prefix}-balance`}
          label={t("dealerFinance.suppliers.filters.balance")}
          value={state.balance ?? ALL}
          options={balanceOptions}
          onValueChange={(value) =>
            onChange({ balance: value === ALL ? null : (value as SupplierBalanceFilter) })
          }
        />
      </div>
      <div className="min-w-[10rem] flex-1 md:max-w-[13rem]">
        <ProviderSelect
          id={`${uid}-${prefix}-rate`}
          label={t("dealerFinance.suppliers.filters.rate")}
          value={state.rate ?? ALL}
          options={rateOptions}
          onValueChange={(value) =>
            onChange({ rate: value === ALL ? null : (value as SupplierRateFilter) })
          }
        />
      </div>
    </>
  );

  return (
    <ProviderCard
      role="search"
      aria-label={t("dealerFinance.suppliers.filters.label")}
      className="p-4"
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-[2_1_16rem] flex-col gap-1.5">
          <span className="text-sm font-medium text-[var(--color-ink-body)] max-md:sr-only">
            {t("dealerFinance.suppliers.filters.search")}
          </span>
          <ProviderSearchBar
            value={searchInput}
            onChange={(value) => setSearchInput(value.slice(0, SUPPLIER_SEARCH_MAX))}
            placeholder={t("dealerFinance.suppliers.filters.searchPlaceholder")}
          />
        </label>

        <div className="hidden flex-[3_1_36rem] flex-wrap items-end gap-3 md:flex">
          {selects("inline")}
          {anyFilter && (
            <Button type="button" variant="ghost" onClick={onClear}>
              <X aria-hidden className="size-4" />
              {t("dealerFinance.suppliers.filters.clear")}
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
          {t("dealerFinance.suppliers.filters.open")}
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
            <SheetTitle>{t("dealerFinance.suppliers.filters.sheetTitle")}</SheetTitle>
            <SheetDescription className="sr-only">
              {t("dealerFinance.suppliers.filters.label")}
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4">{selects("sheet")}</div>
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
                {t("dealerFinance.suppliers.filters.clear")}
              </Button>
            )}
            <SheetClose asChild>
              <Button type="button" className="flex-1">
                {t("dealerFinance.suppliers.filters.apply")}
              </Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </ProviderCard>
  );
}
