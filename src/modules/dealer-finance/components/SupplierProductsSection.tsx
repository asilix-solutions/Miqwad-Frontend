/**
 * The products of a dealer who has no Miqwad rate, from `GET /suppliers/{id}`
 * → `providerServices`. Shown in the supplier drawer in place of the money
 * figures and finance pages: the backend keeps these products out of the
 * Inventory until a rate is set (owner rule, 2026-12-21). Read-only — the
 * dealer manages their products from their own dashboard.
 */
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Info, Package, PackageX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ProviderService } from "@shared/provider-services/types";
import { cn } from "@shared/lib/utils";
import { formatFinanceCount } from "../lib/financeFormat";
import { FinanceMoney } from "./FinanceMoney";

interface SupplierProductsSectionProps {
  /** `null` = the server did not send the list (older backend build). */
  products: ProviderService[] | null;
  currency: string;
}

function ProductThumb({ src }: { src: string | undefined }) {
  return (
    <span
      aria-hidden
      className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-surface-2)] text-[var(--color-muted)]"
    >
      {src ? (
        <img src={src} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <Package className="size-5" />
      )}
    </span>
  );
}

export function SupplierProductsSection({ products, currency }: SupplierProductsSectionProps) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const count = products?.length ?? 0;

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3 border-t border-[var(--color-divider)] pt-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 id={headingId} className="text-sm font-bold text-[var(--color-ink-body)]">
          {t("dealerFinance.suppliers.products.title")}
        </h3>
        {products && products.length > 0 && (
          <Badge tone="neutral" className="tabular-nums">
            {t("dealerFinance.suppliers.products.count", {
              count,
              formatted: formatFinanceCount(count, i18n.language),
            })}
          </Badge>
        )}
      </div>

      <p className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-xs leading-relaxed text-[var(--color-ink-secondary)]">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--color-brand-blue)]" />
        <span>{t("dealerFinance.suppliers.products.notInInventory")}</span>
      </p>

      {products === null ? (
        <p className="text-sm text-[var(--color-muted)]">
          {t("dealerFinance.suppliers.products.unavailable")}
        </p>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-[var(--color-surface-2)]">
            <PackageX aria-hidden className="size-6 text-[var(--color-muted)]" />
          </span>
          <p className="text-sm font-semibold text-[var(--color-ink-body)]">
            {t("dealerFinance.suppliers.products.emptyTitle")}
          </p>
          <p className="max-w-xs text-xs text-[var(--color-muted)]">
            {t("dealerFinance.suppliers.products.emptyHint")}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--color-divider)] rounded-[var(--radius-md)] border border-[var(--color-divider)]">
          {products.map((product) => {
            const outOfStock = product.quantity <= 0;
            return (
              <li key={product.id} className="flex items-center gap-3 p-3">
                <ProductThumb src={product.images[0]} />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="block text-sm font-semibold break-words text-[var(--color-ink-body)]">
                    <bdi>
                      {product.serviceName || t("dealerFinance.suppliers.products.unnamed")}
                    </bdi>
                  </span>
                  <span
                    className={cn(
                      "block text-xs tabular-nums",
                      outOfStock
                        ? "font-semibold text-[var(--color-danger-600)]"
                        : "text-[var(--color-muted)]",
                    )}
                  >
                    {outOfStock
                      ? t("dealerFinance.suppliers.products.outOfStock")
                      : t("dealerFinance.suppliers.products.quantity", {
                          formatted: formatFinanceCount(product.quantity, i18n.language),
                        })}
                  </span>
                </div>
                <FinanceMoney
                  value={product.price}
                  currency={currency}
                  className="shrink-0 text-sm font-bold text-[var(--color-ink-body)]"
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
