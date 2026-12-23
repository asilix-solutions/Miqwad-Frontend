/**
 * One side of the board: header, search, selection line and its own scrolling
 * list. It scrolls inside a viewport-high panel, so the other column is always
 * in reach of a drag, however far down the picked product was.
 */
import { useDeferredValue, useMemo, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { useTranslation } from "react-i18next";
import { Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@shared/lib/utils";
import type { Service } from "@modules/services/service.types";
import { searchProducts, type ProductScope } from "../lib/productBoard";
import { ProductRow } from "./ProductRow";
import { ScopeIcon } from "./ScopeBadge";

const PAGE = 30;

interface Props {
  scope: ProductScope;
  products: Service[];
  selected: ReadonlySet<number>;
  highlighted: ReadonlySet<number>;
  lifted: ReadonlySet<number>;
  /** A product from the other column is being dragged. */
  receiving: boolean;
  canAdd: boolean;
  canMove: boolean;
  canDrag: boolean;
  onAdd: (scope: ProductScope) => void;
  onToggle: (id: number) => void;
  onSelect: (ids: number[], selected: boolean) => void;
  onOpen: (id: number) => void;
  onMove: (product: Service) => void;
}

export function ProductColumn({
  scope,
  products,
  selected,
  highlighted,
  lifted,
  receiving,
  canAdd,
  canMove,
  canDrag,
  onAdd,
  onToggle,
  onSelect,
  onOpen,
  onMove,
}: Props) {
  const { t } = useTranslation();
  const isGeneral = scope === "general";
  const { setNodeRef, isOver } = useDroppable({ id: scope });
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const deferredQuery = useDeferredValue(query);

  const results = useMemo(() => searchProducts(products, deferredQuery), [products, deferredQuery]);
  const visible = results.slice(0, limit);
  const searching = deferredQuery.trim() !== "";
  const selectedCount = products.reduce((n, product) => n + (selected.has(product.id) ? 1 : 0), 0);
  const allSelected = results.length > 0 && results.every((product) => selected.has(product.id));
  const headingId = `dealer-products-${scope}`;

  const changeQuery = (value: string) => {
    setQuery(value);
    setLimit(PAGE);
  };

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-lg)] border bg-[var(--color-surface)] shadow-[var(--shadow-1)]",
        "lg:h-[calc(100dvh-12rem)] lg:min-h-[440px]",
        receiving
          ? "border-dashed border-[var(--color-brand-orange)]"
          : "border-[var(--color-divider)]",
        receiving && isOver && "ring-4 ring-[var(--color-brand-orange)]/20",
      )}
    >
      <header className="flex items-center gap-3 px-4 py-3">
        <ScopeIcon scope={scope} />
        <div className="min-w-0 flex-1">
          <h2
            id={headingId}
            tabIndex={-1}
            className="flex items-baseline gap-2 text-base font-bold outline-none"
          >
            {t(`dealerProducts.scope.${scope}`)}
            <span
              className={cn(
                "text-sm",
                isGeneral ? "text-[var(--color-brand-blue)]" : "text-[var(--color-brand-600)]",
              )}
            >
              {products.length}
            </span>
          </h2>
          <p className="truncate text-xs text-[var(--color-muted)]">
            {t(`dealerProducts.scope.${scope}Hint`)}
          </p>
        </div>
        {canAdd && (
          <Button
            type="button"
            size="sm"
            variant={isGeneral ? "outline" : "primary"}
            onClick={() => onAdd(scope)}
          >
            <Plus aria-hidden />
            {t("dealerProducts.column.add")}
          </Button>
        )}
      </header>

      <div className="border-b border-[var(--color-divider)] px-4 pb-3">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted)]"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
            placeholder={t(
              isGeneral
                ? "dealerProducts.column.searchGeneral"
                : "dealerProducts.column.searchDealer",
            )}
            aria-label={t(
              isGeneral
                ? "dealerProducts.column.searchGeneral"
                : "dealerProducts.column.searchDealer",
            )}
            className="h-11 w-full rounded-[var(--radius-md)] border border-transparent bg-[var(--color-app-bg)] ps-10 pe-10 text-sm outline-none focus-visible:border-[var(--color-brand-orange)] focus-visible:bg-[var(--color-surface)] [&::-webkit-search-cancel-button]:appearance-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => changeQuery("")}
              aria-label={t("dealerProducts.column.clearSearch")}
              className="absolute end-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-divider)]"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
        {canMove && results.length > 0 && (
          <div className="mt-2 flex min-h-8 items-center gap-3 text-xs">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-[var(--color-ink-secondary)]">
              <input
                type="checkbox"
                checked={allSelected}
                ref={(input) => {
                  if (input) input.indeterminate = selectedCount > 0 && !allSelected;
                }}
                onChange={() =>
                  onSelect(
                    results.map((product) => product.id),
                    !allSelected,
                  )
                }
                className="size-[18px] cursor-pointer accent-[var(--color-brand-orange)]"
              />
              {t(
                searching
                  ? "dealerProducts.column.selectResults"
                  : "dealerProducts.column.selectAll",
              )}
            </label>
            {searching && (
              <span className="text-[var(--color-muted)]">
                {t("dealerProducts.column.results", { count: results.length })}
              </span>
            )}
            {selectedCount > 0 && (
              <span className="ms-auto flex items-center gap-1">
                <span className="font-semibold text-[var(--color-brand-700)]">
                  {t("dealerProducts.column.selected", { count: selectedCount })}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSelect(
                      products.map((product) => product.id),
                      false,
                    )
                  }
                  className="cursor-pointer rounded-[var(--radius-xs)] px-2 py-1.5 font-medium text-[var(--color-muted)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-ink-body)]"
                >
                  {t("dealerProducts.column.clearSelection")}
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      <div className="relative min-h-0 flex-1">
        <div className="h-full overflow-y-auto overscroll-contain">
          {visible.length > 0 ? (
            <ul>
              {visible.map((product) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  scope={scope}
                  selected={selected.has(product.id)}
                  highlighted={highlighted.has(product.id)}
                  lifted={lifted.has(product.id)}
                  canMove={canMove}
                  canDrag={canDrag}
                  onToggle={onToggle}
                  onOpen={onOpen}
                  onMove={onMove}
                />
              ))}
            </ul>
          ) : (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-semibold text-[var(--color-ink-body)]">
                {searching
                  ? t("dealerProducts.column.noResults", { query: deferredQuery.trim() })
                  : t(
                      isGeneral
                        ? "dealerProducts.column.emptyGeneral"
                        : "dealerProducts.column.emptyDealer",
                    )}
              </p>
              {!searching && (
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  {t("dealerProducts.column.emptyHint")}
                </p>
              )}
            </div>
          )}
          {results.length > visible.length && (
            <button
              type="button"
              onClick={() => setLimit((current) => current + PAGE)}
              className="w-full cursor-pointer border-t border-[var(--color-divider)] py-3.5 text-sm font-semibold text-[var(--color-brand-blue)] hover:bg-[var(--color-surface-2)]"
            >
              {t("dealerProducts.column.showMore", { count: results.length - visible.length })}
            </button>
          )}
        </div>
        {receiving && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[var(--color-brand-50)]/90 p-6"
          >
            <span
              className={cn(
                "rounded-full border-2 px-5 py-2.5 text-center text-sm font-bold transition-colors motion-reduce:transition-none",
                isOver
                  ? "border-[var(--color-brand-orange)] bg-[var(--color-brand-orange)] text-white"
                  : "border-[var(--color-brand-300)] bg-[var(--color-surface)] text-[var(--color-brand-700)]",
              )}
            >
              {t(
                isGeneral
                  ? "dealerProducts.column.dropToGeneral"
                  : "dealerProducts.column.dropToDealer",
              )}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
