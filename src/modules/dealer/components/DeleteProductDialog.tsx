/**
 * @file DeleteProductDialog.tsx
 *
 * Danger-confirm dialog for product deletion.
 *
 * Backend v2.0.0 (2026-12-27): `DELETE /api/provider-services/{id}` returns
 * 409 with a user-facing `message` when an order, invoice or discount uses
 * the product (orders/invoices block permanently, a discount until the
 * product is removed from it). On 409 the dialog switches to a "can't
 * delete" state that shows that message and what the dealer can do, instead
 * of a generic failure toast. Nothing is deleted in that case.
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Ban, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProviderDialog } from "@shared/provider-ui";
import { useDeleteProductMutation } from "../hooks/useDealerMutations";
import type { Product } from "../types";
import { useToast } from "@shared/components/ui/toastContext";
import { AppError } from "@shared/types/api";

interface Props {
  product: Product | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteProductDialog({ product, open, onOpenChange }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const deleteMutation = useDeleteProductMutation();
  // Set when the backend refuses with 409; holds its message ("" if it sent none).
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);

  const handleOpenChange = (val: boolean) => {
    if (deleteMutation.isPending) return;
    if (!val) setBlockedMessage(null);
    onOpenChange(val);
  };

  const handleConfirm = async () => {
    if (!product) return;
    try {
      await deleteMutation.mutateAsync(product.id);
      toast.success(t("common.deleted"));
      onOpenChange(false);
    } catch (error) {
      if (error instanceof AppError && error.status === 409) {
        setBlockedMessage(error.message ?? "");
        return;
      }
      toast.error(t("common.deleteFailed"));
    }
  };

  const goToDiscounts = () => {
    handleOpenChange(false);
    navigate("/provider/dealer/discounts");
  };

  const productName = product?.serviceName;

  if (blockedMessage !== null) {
    return (
      <ProviderDialog
        open={open}
        onOpenChange={handleOpenChange}
        title={t("dealer.products.deleteBlockedTitle")}
        size="sm"
        blurBackdrop
        footer={
          <>
            <Button type="button" variant="outline" onClick={goToDiscounts}>
              {t("dealer.products.goToDiscounts")}
            </Button>
            <Button type="button" onClick={() => handleOpenChange(false)}>
              {t("common.close")}
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-4" role="alert">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-warning-50)]"
            aria-hidden
          >
            <Ban className="h-5 w-5 text-[var(--color-warning-500)]" />
          </div>
          <div className="flex flex-col gap-3 pt-1">
            <p className="text-sm leading-relaxed font-medium text-[var(--color-ink-body)]">
              {blockedMessage || t("dealer.products.deleteBlockedFallback")}
            </p>
            <ul className="list-disc space-y-1.5 ps-4 text-xs leading-relaxed text-[var(--color-muted)]">
              <li>{t("dealer.products.deleteBlockedOrderInvoice")}</li>
              <li>{t("dealer.products.deleteBlockedDiscount")}</li>
            </ul>
          </div>
        </div>
      </ProviderDialog>
    );
  }

  return (
    <ProviderDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t("dealer.products.deleteConfirmTitle")}
      size="sm"
      blurBackdrop
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={deleteMutation.isPending}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={deleteMutation.isPending}
            className="bg-[var(--color-danger-500)] text-white hover:bg-[var(--color-danger-600,#c0392b)]"
          >
            {deleteMutation.isPending ? t("common.loading") : t("common.confirm")}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-4">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-danger-50)]"
          aria-hidden
        >
          <Trash2 className="h-5 w-5 text-[var(--color-danger-500)]" />
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <p className="text-sm leading-relaxed text-[var(--color-muted)]">
            {t("dealer.products.deleteConfirmBody", { name: productName })}
          </p>
          <p className="text-xs leading-relaxed text-[var(--color-muted)]">
            {t("dealer.products.deleteRuleHint")}
          </p>
        </div>
      </div>
    </ProviderDialog>
  );
}
