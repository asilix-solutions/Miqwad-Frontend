/**
 * Admin «منتجات التجار» (`/admin/dealer-products`). Product names are catalogue
 * services; the admin only decides who may offer them: every provider (general)
 * or dealers only. Desktop shows both types side by side, small screens as tabs.
 */
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PERMISSIONS } from "@shared/auth/permissions";
import { usePermissions } from "@shared/auth/usePermissions";
import { useToast } from "@shared/components/ui/toastContext";
import { cn } from "@shared/lib/utils";
import type { Service } from "@modules/services/service.types";
import { useMoveProductsMutation, useProductsQuery } from "../hooks/useDealerProducts";
import { useIsDesktop } from "../hooks/useIsDesktop";
import { buildBoard, otherScope, PRODUCT_SCOPES, type ProductScope } from "../lib/productBoard";
import { MoveProductsDialog } from "../components/MoveProductsDialog";
import { MoveResultBar } from "../components/MoveResultBar";
import { ProductBoard } from "../components/ProductBoard";
import { ProductColumn } from "../components/ProductColumn";
import { ProductDialog } from "../components/ProductDialog";

interface Move {
  products: Service[];
  target: ProductScope;
}

const NO_SERVICES: Service[] = [];

export function DealerProductsPage() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { can } = usePermissions();
  const canAdd = can(PERMISSIONS.services.create);
  const canMove = can(PERMISSIONS.services.edit);
  const isDesktop = useIsDesktop();

  const products = useProductsQuery();
  const undo = useMoveProductsMutation();
  const services = products.data ?? NO_SERVICES;

  /** Moved or added in this visit, latest first: they lead their column. */
  const [recent, setRecent] = useState<number[]>([]);
  const [highlighted, setHighlighted] = useState<ReadonlySet<number>>(new Set());
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [tab, setTab] = useState<ProductScope>("general");
  const [asked, setAsked] = useState<Move | null>(null);
  const [result, setResult] = useState<Move | null>(null);
  const [form, setForm] = useState<{ scope: ProductScope; productId: number | null } | null>(null);

  const board = useMemo(() => buildBoard(services, recent), [services, recent]);
  const selectedIn = (scope: ProductScope) =>
    board[scope].filter((product) => selected.has(product.id));

  const place = useCallback((ids: number[]) => {
    setRecent((current) => [...ids, ...current.filter((id) => !ids.includes(id))]);
    setHighlighted(new Set(ids));
  }, []);

  const select = useCallback((ids: number[], on: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  }, []);
  const toggle = useCallback((id: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const askMove = useCallback((group: Service[], target: ProductScope) => {
    if (group.length > 0) setAsked({ products: group, target });
  }, []);
  const moveOne = useMemo(
    () => ({
      general: (product: Service) => askMove([product], "dealer"),
      dealer: (product: Service) => askMove([product], "general"),
    }),
    [askMove],
  );
  const open = useMemo(
    () => ({
      general: (productId: number) => setForm({ scope: "general", productId }),
      dealer: (productId: number) => setForm({ scope: "dealer", productId }),
    }),
    [],
  );

  const onMoved = (moved: Service[], target: ProductScope) => {
    const ids = moved.map((product) => product.id);
    place(ids);
    select(ids, false);
    // A retry inside the same dialog adds to what "undo" takes back.
    setResult((current) =>
      asked && current && asked.products.some((product) => current.products.includes(product))
        ? { target, products: [...current.products, ...moved] }
        : { target, products: moved },
    );
  };
  const closeResult = useCallback(() => setResult(null), []);

  const undoMove = async () => {
    if (!result) return;
    const { moved, failed } = await undo.mutateAsync({
      products: result.products,
      target: otherScope(result.target),
    });
    place(moved.map((product) => product.id));
    if (failed.length > 0) {
      setResult({ target: result.target, products: failed.map((failure) => failure.product) });
      toast.error(
        t("dealerProducts.result.undoFailed"),
        t("dealerProducts.result.undoFailedHint", { count: failed.length }),
      );
    } else {
      setResult(null);
      toast.success(t("dealerProducts.result.undone"));
    }
  };

  const openProduct = form?.productId
    ? (services.find((service) => service.id === form.productId) ?? null)
    : null;

  const column = (
    scope: ProductScope,
    drag: { from: ProductScope | null; lifted: ReadonlySet<number> },
  ) => (
    <ProductColumn
      key={scope}
      scope={scope}
      products={board[scope]}
      selected={selected}
      highlighted={highlighted}
      lifted={drag.lifted}
      receiving={drag.from !== null && drag.from !== scope}
      canAdd={canAdd}
      canMove={canMove}
      canDrag={canMove && isDesktop}
      onAdd={(target) => setForm({ scope: target, productId: null })}
      onToggle={toggle}
      onSelect={select}
      onOpen={open[scope]}
      onMove={moveOne[scope]}
    />
  );

  const bulkButton = (scope: ProductScope) => {
    const group = selectedIn(scope);
    const label = t(
      scope === "general" ? "dealerProducts.bulk.toDealer" : "dealerProducts.bulk.toGeneral",
      { count: group.length },
    );
    const Arrow = scope === "general" ? ArrowRight : ArrowLeft;
    return (
      <Button
        key={scope}
        type="button"
        variant={group.length === 0 ? "outline" : scope === "general" ? "primary" : "secondary"}
        disabled={group.length === 0}
        onClick={() => askMove(group, otherScope(scope))}
        aria-label={label}
        title={label}
        className="h-12 w-12 flex-col gap-0.5 px-0"
      >
        <Arrow aria-hidden className="rtl:rotate-180" />
        {group.length > 0 && <span className="text-xs leading-none">{group.length}</span>}
      </Button>
    );
  };

  const mobileSelection = selectedIn(tab);

  return (
    <div dir={i18n.dir()} className="min-w-0 space-y-4">
      <header>
        <h1 className="text-[22px] font-bold text-[var(--color-ink-body)]">
          {t("dealerProducts.title")}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {t(canMove && isDesktop ? "dealerProducts.subtitle" : "dealerProducts.subtitleTouch")}
        </p>
      </header>

      {products.isPending ? (
        <div className="grid gap-6 lg:grid-cols-2" aria-busy="true">
          {PRODUCT_SCOPES.map((scope) => (
            <div
              key={scope}
              className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-4 max-lg:last:hidden"
            >
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton
                  key={index}
                  className="h-12 w-full rounded-[var(--radius-sm)] bg-[var(--color-app-bg)]"
                />
              ))}
            </div>
          ))}
        </div>
      ) : products.isError && !products.data ? (
        <div
          role="alert"
          className="space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-10 text-center"
        >
          <p className="text-sm font-semibold text-[var(--color-danger-600)]">
            {t("dealerProducts.loadError")}
          </p>
          <Button type="button" variant="outline" onClick={() => void products.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : (
        // Frozen while a move is being undone: a second write to the same product would race it.
        <div
          inert={undo.isPending}
          className={cn("space-y-4 transition-opacity", undo.isPending && "opacity-60")}
        >
          <ProductBoard board={board} selected={selected} onDrop={askMove}>
            {(drag) =>
              isDesktop ? (
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-4">
                  {column("general", drag)}
                  {canMove ? (
                    <div className="flex flex-col justify-center gap-3">
                      {PRODUCT_SCOPES.map(bulkButton)}
                    </div>
                  ) : (
                    <div />
                  )}
                  {column("dealer", drag)}
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    role="group"
                    aria-label={t("dealerProducts.scope.tabs")}
                    className="grid grid-cols-2 gap-1 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-1"
                  >
                    {PRODUCT_SCOPES.map((scope) => (
                      <button
                        key={scope}
                        type="button"
                        aria-pressed={tab === scope}
                        onClick={() => setTab(scope)}
                        className={cn(
                          "min-h-11 cursor-pointer rounded-[var(--radius-sm)] text-sm font-semibold transition-colors",
                          tab === scope
                            ? "bg-[var(--color-brand-blue)] text-white"
                            : "text-[var(--color-ink-secondary)]",
                        )}
                      >
                        {t(
                          scope === "general"
                            ? "dealerProducts.scope.tabGeneral"
                            : "dealerProducts.scope.tabDealer",
                        )}{" "}
                        ({board[scope].length})
                      </button>
                    ))}
                  </div>
                  {column(tab, drag)}
                  {canMove && mobileSelection.length > 0 && (
                    <div className="sticky bottom-3 z-10">
                      <Button
                        type="button"
                        block
                        variant={tab === "general" ? "primary" : "secondary"}
                        onClick={() => askMove(mobileSelection, otherScope(tab))}
                      >
                        {t(
                          tab === "general"
                            ? "dealerProducts.bulk.toDealer"
                            : "dealerProducts.bulk.toGeneral",
                          { count: mobileSelection.length },
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              )
            }
          </ProductBoard>
          {board.otherCount > 0 && (
            <p className="flex items-center gap-2 text-xs text-[var(--color-muted)]">
              <Info aria-hidden className="size-4 shrink-0" />
              {t("dealerProducts.column.otherTypes", { count: board.otherCount })}
            </p>
          )}
        </div>
      )}

      {asked && (
        <MoveProductsDialog
          products={asked.products}
          target={asked.target}
          onClose={() => setAsked(null)}
          onMoved={onMoved}
        />
      )}
      {result && !asked && (
        <MoveResultBar
          moved={result.products}
          target={result.target}
          undoing={undo.isPending}
          onUndo={() => void undoMove()}
          onClose={closeResult}
        />
      )}
      {form && (form.productId === null || openProduct) && (
        <ProductDialog
          key={form.productId ?? "new"}
          product={openProduct}
          scope={form.scope}
          services={services}
          onClose={() => setForm(null)}
          onPlaced={(id) => place([id])}
        />
      )}
    </div>
  );
}
