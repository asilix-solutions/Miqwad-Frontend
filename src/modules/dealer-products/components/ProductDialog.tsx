/**
 * Add a product name, or open one: name, type, categories and the dealers
 * offering it. Everything is saved with one button, and a type change shows who
 * gains or loses the product before it is saved.
 */
import { useId, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@shared/auth/usePermissions";
import { PERMISSIONS } from "@shared/auth/permissions";
import { useToast } from "@shared/components/ui/toastContext";
import { formatDate } from "@shared/lib/formatDate";
import { AppError } from "@shared/types/api";
import { ProviderServiceSaveErrorBanner } from "@shared/provider-services/components/ProviderServiceSaveErrorBanner";
import type { ProviderServiceSaveError } from "@shared/provider-services/lib/saveError";
import { resolveServiceSaveError } from "@modules/services/lib/serviceSaveError";
import type { Service } from "@modules/services/service.types";
import {
  useAddProductMutation,
  useEditProductMutation,
  useRemoveProductMutation,
} from "../hooks/useDealerProducts";
import { useReturnFocus } from "../hooks/useReturnFocus";
import { findDuplicate, scopeOf, type ProductScope } from "../lib/productBoard";
import {
  changedFields,
  productFormDefaults,
  productFormSchema,
  type ProductFormValues,
} from "../lib/productForm";
import { ProductCategoriesField } from "./ProductCategoriesField";
import { ProductOffers } from "./ProductOffers";
import { ProductScopeField, ScopeImpact } from "./ProductScopeField";
import { ScopeBadge } from "./ScopeBadge";

const NAME_MAX = 150;

interface Props {
  /** Null adds a new product. */
  product: Service | null;
  /** Column the dialog was opened from. */
  scope: ProductScope;
  /** Whole catalogue, for the duplicate check and the parent's name. */
  services: Service[];
  onClose: () => void;
  /** The product was added, or changed column. */
  onPlaced: (id: number) => void;
}

function resolveRemoveError(error: unknown): ProviderServiceSaveError {
  const resolved = resolveServiceSaveError(error);
  if (!(error instanceof AppError) || error.status === undefined || error.status >= 500) {
    return resolved;
  }
  return {
    ...resolved,
    titleKey: "dealerProducts.remove.failedTitle",
    fallbackKey: error.status === 409 ? "dealerProducts.remove.inUse" : resolved.fallbackKey,
  };
}

export function ProductDialog({ product, scope, services, onClose, onPlaced }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { can } = usePermissions();
  const ids = useId();
  const returnFocus = useReturnFocus(`dealer-products-${scope}`);
  /** The product as it was when the form opened; `product` follows the refetched list. */
  const [opened] = useState(product);
  const add = useAddProductMutation();
  const edit = useEditProductMutation();
  const remove = useRemoveProductMutation();
  const [error, setError] = useState<ProviderServiceSaveError | null>(null);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);

  const saving = add.isPending || edit.isPending;
  const busy = saving || remove.isPending;
  const canSave = can(product ? PERMISSIONS.services.edit : PERMISSIONS.services.create);
  const readOnly = busy || !canSave || confirmingRemoval;

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: productFormDefaults(product, scope),
  });
  const values = useWatch({ control }) as ProductFormValues;

  const storedScope = opened ? scopeOf(opened) : null;
  const changes = opened ? changedFields(opened, values) : null;
  const dirty = changes ? Object.keys(changes).length > 0 : values.name.trim() !== "";
  const duplicate = findDuplicate(services, values.name, product?.id);
  const duplicateScope = duplicate && scopeOf(duplicate);
  const parent = product?.parentServiceId
    ? services.find((service) => service.id === product.parentServiceId)
    : undefined;

  const nameError = errors.name?.message
    ? t(errors.name.message)
    : duplicate
      ? t(
          duplicateScope === "general"
            ? "dealerProducts.form.duplicateGeneral"
            : duplicateScope === "dealer"
              ? "dealerProducts.form.duplicateDealer"
              : "dealerProducts.form.duplicateOther",
        )
      : null;

  const submit = handleSubmit(async (draft) => {
    if (duplicate || confirmingRemoval) return;
    setError(null);
    try {
      if (opened) {
        const edited = changedFields(opened, draft);
        await edit.mutateAsync({ id: opened.id, changes: edited });
        if (edited.scope) onPlaced(opened.id);
        toast.success(t("dealerProducts.form.saved", { name: draft.name }));
      } else {
        const created = await add.mutateAsync(draft);
        onPlaced(created.id);
        toast.success(t("dealerProducts.form.added", { name: draft.name }));
      }
      onClose();
    } catch (failure) {
      setError(resolveServiceSaveError(failure));
    }
  });

  const removeProduct = async () => {
    if (!product) return;
    setError(null);
    try {
      await remove.mutateAsync(product.id);
      toast.success(t("dealerProducts.remove.done", { name: product.name }));
      onClose();
    } catch (failure) {
      setConfirmingRemoval(false);
      setError(resolveRemoveError(failure));
    }
  };

  const submitLabel = !product
    ? "dealerProducts.form.submitAdd"
    : changes?.scope === "dealer"
      ? "dealerProducts.form.submitMoveToDealer"
      : changes?.scope === "general"
        ? "dealerProducts.form.submitMoveToGeneral"
        : "dealerProducts.form.submitEdit";

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        dir={i18n.dir()}
        // A stray click outside must not throw away what was typed; Cancel, X and Esc still close.
        onInteractOutside={(event) => dirty && event.preventDefault()}
        onCloseAutoFocus={returnFocus}
        // Opening a product is mostly to read it; do not select its name or raise a phone keyboard.
        onOpenAutoFocus={(event) => {
          if (!product) return;
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden border-[var(--color-divider)] bg-[var(--color-surface)] p-0 sm:max-w-[600px]"
      >
        <DialogHeader className="gap-1.5 border-b border-[var(--color-divider)] py-5 ps-6 pe-12 text-start sm:text-start">
          <DialogTitle className="flex flex-wrap items-center gap-x-3 gap-y-1.5 leading-snug">
            <bdi className="min-w-0 break-words">
              {product ? product.name : t("dealerProducts.form.addTitle")}
            </bdi>
            {storedScope && <ScopeBadge scope={storedScope} />}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {product
              ? [
                  t("dealerProducts.form.addedOn", {
                    date: formatDate(product.createdAt, i18n.language, {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    }),
                  }),
                  parent && t("dealerProducts.form.parent", { name: parent.name }),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : t("dealerProducts.form.addHint")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
            {error && <ProviderServiceSaveErrorBanner error={error} />}

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <Label htmlFor={`${ids}-name`} className="font-bold">
                  {t("dealerProducts.form.name")}
                </Label>
                <span dir="ltr" className="text-xs text-[var(--color-muted)]">
                  {values.name.trim().length} / {NAME_MAX}
                </span>
              </div>
              <Input
                id={`${ids}-name`}
                autoComplete="off"
                placeholder={t("dealerProducts.form.namePlaceholder")}
                disabled={readOnly}
                invalid={nameError !== null}
                aria-describedby={nameError ? `${ids}-name-error` : undefined}
                {...register("name")}
              />
              {nameError && (
                <p
                  id={`${ids}-name-error`}
                  role="alert"
                  className="text-xs text-[var(--color-danger-600)]"
                >
                  {nameError}
                </p>
              )}
            </div>

            <div>
              <h3 id={`${ids}-type`} className="text-sm font-bold">
                {t("dealerProducts.form.type")}
              </h3>
              <p className="mt-0.5 mb-3 text-xs text-[var(--color-muted)]">
                {t("dealerProducts.form.typeHint")}
              </p>
              <Controller
                control={control}
                name="scope"
                render={({ field }) => (
                  <ProductScopeField
                    value={field.value}
                    onChange={field.onChange}
                    disabled={readOnly}
                    labelledBy={`${ids}-type`}
                  />
                )}
              />
              {storedScope && changes?.scope && (
                <ScopeImpact from={storedScope} to={changes.scope} />
              )}
            </div>

            <div>
              <h3 className="mb-2.5 text-sm font-bold">
                {t("dealerProducts.form.categories")}{" "}
                <span className="font-normal text-[var(--color-muted)]">
                  {t("dealerProducts.form.optional")}
                </span>
              </h3>
              <Controller
                control={control}
                name="categories"
                render={({ field }) => (
                  <ProductCategoriesField
                    value={field.value}
                    onChange={field.onChange}
                    disabled={readOnly}
                  />
                )}
              />
            </div>

            {product && <ProductOffers serviceId={product.id} />}
          </div>

          <div className="border-t border-[var(--color-divider)] bg-[var(--color-surface-2)] px-6 py-4">
            {confirmingRemoval && product ? (
              <div className="flex flex-wrap items-center gap-3" role="alert">
                <p className="min-w-56 flex-1 text-sm font-medium">
                  {t("dealerProducts.remove.question", { name: product.name })}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  autoFocus
                  disabled={remove.isPending}
                  onClick={() => setConfirmingRemoval(false)}
                >
                  {t("dealerProducts.remove.cancel")}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  loading={remove.isPending}
                  onClick={() => void removeProduct()}
                >
                  {t("dealerProducts.remove.confirm")}
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                {product && can(PERMISSIONS.services.delete) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy}
                    onClick={() => setConfirmingRemoval(true)}
                    aria-label={t("dealerProducts.remove.action")}
                    title={t("dealerProducts.remove.action")}
                    className="text-[var(--color-danger-500)] hover:bg-[var(--color-danger-50)]"
                  >
                    <Trash2 aria-hidden />
                  </Button>
                )}
                <div className="ms-auto flex flex-wrap gap-3">
                  <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
                    {t(canSave && dirty ? "common.cancel" : "dealerProducts.form.close")}
                  </Button>
                  {canSave && (
                    <Button
                      type="submit"
                      loading={saving}
                      disabled={busy || !dirty || duplicate !== undefined}
                    >
                      {t(submitLabel)}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
