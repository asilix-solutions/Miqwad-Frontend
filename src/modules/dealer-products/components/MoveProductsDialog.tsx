/**
 * Confirms a move and stays open while it runs, because each product is saved
 * on its own. Products that were not moved are listed with the backend's reason
 * and can be tried again.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, Check, Info } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { resolveServiceSaveError } from "@modules/services/lib/serviceSaveError";
import type { Service } from "@modules/services/service.types";
import { useMoveProductsMutation } from "../hooks/useDealerProducts";
import { useReturnFocus } from "../hooks/useReturnFocus";
import { otherScope, type MoveFailure, type ProductScope } from "../lib/productBoard";
import { ScopeBadge, ScopeIcon } from "./ScopeBadge";

interface Props {
  products: Service[];
  target: ProductScope;
  onClose: () => void;
  /** Called after each run with what the server confirmed. */
  onMoved: (moved: Service[], target: ProductScope) => void;
}

export function MoveProductsDialog({ products, target, onClose, onMoved }: Props) {
  const { t, i18n } = useTranslation();
  const move = useMoveProductsMutation();
  const returnFocus = useReturnFocus(`dealer-products-${target}`);
  const [pending, setPending] = useState(products);
  const [done, setDone] = useState(0);
  const [failures, setFailures] = useState<MoveFailure[]>([]);

  const toDealer = target === "dealer";
  const single = products.length === 1;
  const effects = toDealer
    ? "dealerProducts.move.effectsToDealer"
    : "dealerProducts.move.effectsToGeneral";

  const run = async () => {
    setDone(0);
    const { moved, failed } = await move.mutateAsync({
      products: pending,
      target,
      onProgress: setDone,
    });
    if (moved.length > 0) onMoved(moved, target);
    setFailures(failed);
    setPending(failed.map((failure) => failure.product));
    if (failed.length === 0) onClose();
  };

  const title = single
    ? t(toDealer ? "dealerProducts.move.titleToDealer" : "dealerProducts.move.titleToGeneral", {
        name: products[0].name,
      })
    : t(
        toDealer
          ? "dealerProducts.move.bulkTitleToDealer"
          : "dealerProducts.move.bulkTitleToGeneral",
        { count: products.length },
      );

  return (
    <Dialog open onOpenChange={(open) => !open && !move.isPending && onClose()}>
      <DialogContent
        dir={i18n.dir()}
        onCloseAutoFocus={returnFocus}
        className="flex max-h-[85dvh] flex-col border-[var(--color-divider)] bg-[var(--color-surface)] sm:max-w-[480px]"
      >
        <DialogHeader className="flex-row items-center gap-3 pe-8 text-start sm:text-start">
          <ScopeIcon scope={target} />
          <DialogTitle className="text-base leading-snug break-words">{title}</DialogTitle>
        </DialogHeader>

        <div className="min-h-0 space-y-4 overflow-y-auto">
          {failures.length > 0 ? (
            <div role="alert" className="space-y-3">
              <p className="text-sm font-semibold text-[var(--color-danger-600)]">
                {single
                  ? t("dealerProducts.move.failed")
                  : t("dealerProducts.move.partial", {
                      moved: products.length - failures.length,
                      total: products.length,
                    })}
              </p>
              <ul className="space-y-2">
                {failures.map(({ product, error }) => {
                  const reason = resolveServiceSaveError(error);
                  return (
                    <li
                      key={product.id}
                      className="rounded-[var(--radius-sm)] bg-[var(--color-danger-50)] px-3 py-2"
                    >
                      <bdi className="block text-sm font-semibold break-words">{product.name}</bdi>
                      <span dir="auto" className="block text-xs text-[var(--color-danger-600)]">
                        {reason.messages.join(" ") || t(reason.fallbackKey)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center gap-3 rounded-[var(--radius-md)] bg-[var(--color-app-bg)] py-4">
                <ScopeBadge scope={otherScope(target)} />
                <ArrowRight aria-hidden className="size-4 rtl:rotate-180" />
                <ScopeBadge scope={target} />
              </div>
              {!single && (
                <ul className="max-h-40 overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--color-divider)] text-sm">
                  {products.map((product) => (
                    <li
                      key={product.id}
                      className="border-b border-[var(--color-divider)] px-3 py-2 break-words last:border-b-0"
                    >
                      <bdi>{product.name}</bdi>
                    </li>
                  ))}
                </ul>
              )}
              <DialogDescription asChild className="text-[var(--color-ink-secondary)]">
                <ul className="space-y-2.5">
                  <li className="flex gap-2.5">
                    <Info
                      aria-hidden
                      className="mt-0.5 size-4 shrink-0 text-[var(--color-brand-600)]"
                    />
                    <span className="font-semibold">{t(`${effects}.change`)}</span>
                  </li>
                  {[t(`${effects}.keep`), t("dealerProducts.move.unchanged")].map((line) => (
                    <li key={line} className="flex gap-2.5">
                      <Check
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-[var(--color-success-500)]"
                      />
                      {line}
                    </li>
                  ))}
                </ul>
              </DialogDescription>
            </>
          )}

          {move.isPending && pending.length > 1 && (
            <div className="space-y-1.5" role="status">
              <p className="text-xs font-medium">
                {t("dealerProducts.move.running", { done, total: pending.length })}
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--color-divider)]">
                <div
                  className="h-full rounded-full bg-[var(--color-brand-orange)] transition-[width] motion-reduce:transition-none"
                  style={{ width: `${(done / pending.length) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={move.isPending}>
            {t(failures.length > 0 ? "dealerProducts.form.close" : "common.cancel")}
          </Button>
          <Button type="button" onClick={() => void run()} loading={move.isPending}>
            {failures.length > 0
              ? t("dealerProducts.move.retry")
              : single
                ? t("dealerProducts.move.confirm")
                : t("dealerProducts.move.confirmBulk", { count: products.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
