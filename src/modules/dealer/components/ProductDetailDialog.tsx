/**
 * @file ProductDetailDialog.tsx
 *
 * Product detail dialog with blurred backdrop. Displays the offered
 * service, price, quantity and notes, and exposes Edit / Delete actions.
 *
 * Built on ProviderDialog with blurBackdrop={true}.
 * Dealer-specific — lives in modules/dealer/components/.
 */

import { useTranslation } from "react-i18next";
import { Car, Pencil, Trash2, Wrench } from "lucide-react";
import { ProviderDialog } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@shared/lib/utils";
import type { Product } from "../types";
import { formatYearsRange, hasFitment, summarizeFitment } from "@shared/provider-services";

// ── Types ─────────────────────────────────────────────────────────────────────

/** Props for {@link ProductDetailDialog}. */
export interface ProductDetailDialogProps {
  product: Product;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

/** Full product detail dialog with blurred backdrop. */
export function ProductDetailDialog({
  product,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: ProductDetailDialogProps) {
  const { t, i18n } = useTranslation();

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat(i18n.language === "ar" ? "ar-SA" : "en-US", {
      style: "currency",
      currency: "SAR",
    }).format(amount);

  return (
    <ProviderDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("dealer.products.detail.title")}
      size="md"
      blurBackdrop
      footer={
        <div className="flex w-full items-center gap-2">
          {/* Danger action on the start side */}
          <Button
            variant="ghost"
            size="sm"
            className="text-[var(--color-danger-500)] hover:bg-[var(--color-danger-50)] hover:text-[var(--color-danger-500)]"
            onClick={() => onDelete(product)}
          >
            <Trash2 className="me-1.5 h-4 w-4" aria-hidden />
            {t("common.delete")}
          </Button>

          <div className="flex-1" aria-hidden />

          {/* Primary action on the end side */}
          <Button size="sm" onClick={() => onEdit(product)}>
            <Pencil className="me-1.5 h-4 w-4" aria-hidden />
            {t("common.edit")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Icon + service name */}
        <div className="flex items-center gap-3">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-surface-2)]"
            aria-hidden
          >
            {product.images[0] ? (
              <img src={product.images[0]} alt="" className="h-full w-full object-cover" />
            ) : (
              <Wrench className="h-6 w-6 text-[var(--color-muted)]" />
            )}
          </div>
          <h2 className="text-lg font-semibold leading-snug text-[var(--color-ink-body)]">
            {product.serviceName}
          </h2>
        </div>

        {/* Image gallery — read-only, no removal path (backend limitation) */}
        {product.images.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {product.images.map((url) => (
              <div
                key={url}
                className="h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-2)]"
              >
                <img src={url} alt="" className="h-full w-full object-cover" />
              </div>
            ))}
          </div>
        )}

        {/* Structured fitment (brand / model / year) — what the mobile app shows */}
        {hasFitment(product) ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface-2)]/60 p-3 text-sm">
            <p className="mb-1.5 flex items-center gap-1.5 font-medium text-[var(--color-ink-body)]">
              <Car className="h-4 w-4 text-[var(--color-brand-orange)]" aria-hidden />
              {t("dealer.products.form.sectionFitment")}
            </p>
            {product.brands.length + product.models.length > 0 && (
              <p className="text-[var(--color-ink-body)]" dir="auto">
                {summarizeFitment(product, i18n.language).vehicles}
              </p>
            )}
            <p className="mt-1 text-[var(--color-muted)]">
              {t("providerService.fitment.yearsLabel")}:{" "}
              <span className="tabular-nums text-[var(--color-ink-body)]">
                {formatYearsRange(product.years) ?? t("providerService.fitment.anyYear")}
              </span>
            </p>
          </div>
        ) : (
          <p className="flex items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-warning-50)] px-3 py-2 text-xs font-medium text-[var(--color-warning-500)]">
            <Car className="h-4 w-4 shrink-0" aria-hidden />
            {t("dealer.products.fitmentMissingHint")}
          </p>
        )}

        {/* Extra free-text compatibility */}
        {product.isCompatibleWith && (
          <p className="text-sm text-[var(--color-muted)]">
            <span className="font-medium text-[var(--color-ink-body)]">
              {t("dealer.products.form.isCompatibleWith")}:{" "}
            </span>
            {product.isCompatibleWith}
          </p>
        )}

        {/* Price — prominent */}
        <span className="tabular-nums text-2xl font-bold text-[var(--color-brand-orange)]">
          {formatCurrency(product.price)}
        </span>

        {/* Meta grid */}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="text-[var(--color-muted)]">{t("dealer.products.colQuantity")}</dt>
            <dd
              className={cn(
                "mt-0.5 font-medium",
                product.quantity === 0
                  ? "text-[var(--color-warning-500)]"
                  : "text-[var(--color-ink-body)]",
              )}
            >
              {product.quantity === 0 ? t("dealer.products.outOfStock") : product.quantity}
            </dd>
          </div>
        </dl>

        {/* Divider */}
        <div className="border-t border-[var(--color-divider)]" />

        {/* Notes */}
        <div>
          <p className="mb-1 text-xs font-medium text-[var(--color-muted)]">
            {t("dealer.products.form.notes")}
          </p>
          {product.notes ? (
            <p className="text-sm leading-relaxed text-[var(--color-ink-body)]">{product.notes}</p>
          ) : (
            <p className="text-sm italic text-[var(--color-muted)]">
              {t("dealer.products.detail.noNotes")}
            </p>
          )}
        </div>
      </div>
    </ProviderDialog>
  );
}
