/**
 * @file ProductFormDialog.tsx
 *
 * Dealer product create / edit dialog.
 * Allows automotive dealers to add catalog-backed products into their active inventory
 * with unit pricing, stock quantity, vehicle compatibility fitment, images, and notes.
 *
 * UX Redesign Iteration 2:
 * - Structured information hierarchy: Item Selection -> Pricing & Stock -> Details -> Images
 * - Clean currency affix container completely isolated from numeric input text area
 * - Dedicated tactile quantity stepper with unit indicator and keyboard entry
 * - Inviting catalog picker CTA and anchored confirmed item card
 * - Responsive 2-column pricing & stock layout with size="lg" breathing room
 * - Full RTL/LTR compliance with clear required asterisks and localized inline errors
 */

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import {
  Car,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Loader2,
  Lock,
  Package,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ProviderCurrencyInput,
  ProviderDialog,
  ProviderInput,
  ProviderQuantityInput,
  ProviderTextarea,
} from "@shared/provider-ui";
import { useDealerProductsQuery } from "../hooks/useDealerQueries";
import {
  useCreateProductMutation,
  useDeleteProductImagesMutation,
  useUpdateProductMutation,
} from "../hooks/useDealerMutations";
import { productSchema, type ProductFormValues } from "../schemas/productSchema";
import type { Product, ServiceCatalogItem } from "../types";
import { useToast } from "@shared/components/ui/toastContext";
import { ServicePicker } from "./ServicePicker";
import {
  findUnsavableClears,
  FitmentClearNotice,
  ProviderServiceFitmentFields,
  ProviderServiceImagesPicker,
  ProviderServiceSaveErrorBanner,
  resolveProviderServiceSaveError,
  useUploadProgress,
  restoreCleared,
  toFitmentIds,
  type FitmentValue,
  type ProviderServiceSaveError,
} from "@shared/provider-services";
import { cn } from "@shared/lib/utils";

interface Props {
  mode: "create" | "edit";
  product?: Product;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProductFormDialog({ mode, product, open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();

  const productsQuery = useDealerProductsQuery();
  const uploadProgress = useUploadProgress();
  const createMutation = useCreateProductMutation(uploadProgress.setPercent);
  const updateMutation = useUpdateProductMutation(uploadProgress.setPercent);
  const deleteImagesMutation = useDeleteProductImagesMutation();
  const isPending =
    createMutation.isPending || updateMutation.isPending || deleteImagesMutation.isPending;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedServiceName, setSelectedServiceName] = useState("");
  const [saveError, setSaveError] = useState<ProviderServiceSaveError | null>(null);
  // Existing images the dealer marked for removal — applied only on save.
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    reset,
    watch,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      serviceId: "",
      quantity: 1,
      price: 0,
      notes: "",
      isCompatibleWith: "",
      brandIds: [],
      modelIds: [],
      years: [],
      files: [],
    },
  });

  const files = watch("files") ?? [];
  const quantityValue = watch("quantity") ?? 1;
  const fitment = {
    brandIds: watch("brandIds") ?? [],
    modelIds: watch("modelIds") ?? [],
    years: watch("years") ?? [],
  };
  const storedProduct = mode === "edit" ? product : undefined;
  const clearedFitment = findUnsavableClears(storedProduct, fitment);
  const clearNoticeRef = useRef<HTMLDivElement>(null);

  const setFitment = (next: FitmentValue) => {
    setValue("brandIds", next.brandIds, { shouldDirty: true });
    setValue("modelIds", next.modelIds, { shouldDirty: true });
    setValue("years", next.years, { shouldDirty: true });
  };

  useEffect(() => {
    if (!open) return;
    setSaveError(null);
    setRemovedImageIds([]);
    if (mode === "edit" && product) {
      reset({
        serviceId: product.serviceId,
        quantity: product.quantity,
        price: product.price,
        notes: product.notes ?? "",
        isCompatibleWith: product.isCompatibleWith ?? "",
        ...toFitmentIds(product),
        files: [],
      });
      setSelectedServiceName(product.serviceName);
    } else {
      reset({
        serviceId: "",
        quantity: 1,
        price: 0,
        notes: "",
        isCompatibleWith: "",
        brandIds: [],
        modelIds: [],
        years: [],
        files: [],
      });
      setSelectedServiceName("");
    }
  }, [open, mode, product, reset]);

  // Services already offered — excludes the row being edited so its own service isn't self-disabled.
  const existingServiceIds = new Set(
    (productsQuery.data?.items ?? [])
      .filter((p) => !(mode === "edit" && product && p.id === product.id))
      .map((p) => p.serviceId),
  );

  const handleServiceSelect = (service: ServiceCatalogItem) => {
    setValue("serviceId", service.id, { shouldValidate: true });
    setSelectedServiceName(service.name);
    setPickerOpen(false);
    setFocus("price");
  };

  const onSubmit = async (data: ProductFormValues) => {
    setSaveError(null);
    if (clearedFitment.length > 0) {
      clearNoticeRef.current?.scrollIntoView({ block: "center" });
      return;
    }
    uploadProgress.setPercent(null);
    try {
      if (mode === "create") {
        await createMutation.mutateAsync(data);
        toast.success(t("common.saved"));
      } else if (mode === "edit" && product) {
        // Removals go first: the backend caps an offering at 10 images, so
        // replacing images must free slots before the PUT appends new ones.
        // A retry is safe — an image that is already gone counts as removed.
        if (removedImageIds.length > 0) {
          try {
            await deleteImagesMutation.mutateAsync({
              productId: product.id,
              attachmentIds: removedImageIds,
            });
          } catch {
            toast.error(t("providerService.imagesPicker.imagesDeleteFailed"));
            onOpenChange(false);
            return;
          }
        }
        await updateMutation.mutateAsync({ id: product.id, values: data });
        toast.success(t("common.saved"));
      }
      onOpenChange(false);
    } catch (error) {
      setSaveError(resolveProviderServiceSaveError(error));
    }
  };

  return (
    <>
      <ProviderDialog
        open={open}
        onOpenChange={(val) => !isPending && onOpenChange(val)}
        blurBackdrop
        title={
          mode === "create"
            ? t("dealer.products.form.createTitle")
            : t("dealer.products.form.editTitle")
        }
        description={
          mode === "create"
            ? t("dealer.products.form.createSubtitle")
            : t("dealer.products.form.editSubtitle")
        }
        size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
              className="min-w-[100px]"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              form="product-form"
              disabled={isPending}
              className="min-w-[130px] bg-[var(--color-brand-orange)] text-white hover:bg-[var(--color-brand-orange-hover)]"
            >
              {isPending ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  <span className="tabular-nums">{uploadProgress.label}</span>
                </>
              ) : mode === "create" ? (
                t("dealer.products.form.saveBtn")
              ) : (
                t("common.save")
              )}
            </Button>
          </div>
        }
      >
        <form
          id="product-form"
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-6"
          dir={i18n.dir()}
        >
          {saveError && <ProviderServiceSaveErrorBanner error={saveError} />}

          {/* ── Section 1: Item Identity & Catalog Selection ──────────────── */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-[var(--color-ink-body)]">
                {t("dealer.products.form.sectionItem")}
                <span
                  className="ms-1 font-bold text-[var(--color-danger-500)] select-none"
                  aria-hidden="true"
                >
                  *
                </span>
              </label>
              <span className="text-xs text-[var(--color-muted)]">
                {t("dealer.products.form.sectionItemSubtitle")}
              </span>
            </div>

            {selectedServiceName ? (
              /* Selected State Card */
              <div
                className={cn(
                  "flex items-center justify-between gap-3.5 rounded-[var(--radius-md)] border p-3.5 shadow-xs transition-all",
                  mode === "edit"
                    ? "border-[var(--color-divider)] bg-[var(--color-surface-2)]"
                    : "border-[var(--color-brand-orange)]/40 bg-[var(--color-brand-50)]/30 hover:border-[var(--color-brand-orange)]",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-brand-orange)]/10 text-[var(--color-brand-orange)]">
                    <Package className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--color-ink-body)]">
                        {selectedServiceName}
                      </p>
                      <span className="hidden items-center gap-1 rounded-full bg-[var(--color-success-50)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-success-500)] sm:inline-flex">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {t("dealer.products.form.verifiedCatalogItem")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                      {mode === "edit"
                        ? t("dealer.products.form.immutableHint")
                        : t("dealer.products.form.selectedItem")}
                    </p>
                  </div>
                </div>

                {mode === "create" && !isPending && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setPickerOpen(true)}
                    className="h-8 shrink-0 text-xs font-medium text-[var(--color-brand-orange)] hover:bg-[var(--color-brand-orange)]/10 hover:text-[var(--color-brand-orange-hover)]"
                  >
                    {t("dealer.products.form.changeItem")}
                  </Button>
                )}

                {mode === "edit" && (
                  <div className="flex shrink-0 items-center gap-1 text-xs text-[var(--color-muted)]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                )}
              </div>
            ) : (
              /* Empty Call to Action Card */
              <button
                type="button"
                disabled={mode === "edit" || isPending}
                onClick={() => setPickerOpen(true)}
                aria-required="true"
                className={cn(
                  "group flex w-full items-center justify-between gap-4 rounded-[var(--radius-md)] border-2 border-dashed p-4 text-start transition-all",
                  errors.serviceId
                    ? "border-[var(--color-danger-500)] bg-[var(--color-danger-50)]/30"
                    : "border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-brand-orange)] hover:bg-[var(--color-brand-50)]/20",
                )}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface-2)] text-[var(--color-brand-orange)] shadow-xs transition-transform group-hover:scale-105">
                    <Search className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--color-ink-body)] transition-colors group-hover:text-[var(--color-brand-orange)]">
                      {t("dealer.products.form.selectPrompt")}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--color-muted)]">
                      {t("dealer.products.form.servicePlaceholder")}
                    </p>
                  </div>
                </div>

                <span className="flex shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-divider)] bg-[var(--color-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-secondary)] shadow-xs transition-colors group-hover:border-[var(--color-brand-orange)] group-hover:text-[var(--color-brand-orange)]">
                  <span>{t("dealer.products.form.browseCatalog")}</span>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>
            )}

            {errors.serviceId && (
              <p role="alert" className="text-xs font-medium text-[var(--color-danger-500)]">
                {t(errors.serviceId.message!)}
              </p>
            )}
          </div>

          {/* ── Section 2: Pricing and Inventory Stock ────────────────────── */}
          <div className="space-y-4 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface-2)]/50 p-4">
            <div className="flex items-center gap-2 border-b border-[var(--color-divider)] pb-2.5">
              <CircleDollarSign
                className="h-4 w-4 text-[var(--color-brand-orange)]"
                aria-hidden="true"
              />
              <div className="flex min-w-0 items-baseline gap-2">
                <h3 className="text-sm font-semibold text-[var(--color-ink-body)]">
                  {t("dealer.products.form.sectionPricing")}
                </h3>
                <span className="text-xs text-[var(--color-muted)]">
                  {t("dealer.products.form.sectionPricingSubtitle")}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ProviderCurrencyInput
                id="price"
                required
                label={t("dealer.products.form.price")}
                unitContext={t("dealer.products.form.unit", "وحدة")}
                currencyLabel={t("common.sar", "ر.س")}
                hint={t("dealer.products.form.pricePerUnit")}
                error={errors.price ? t(errors.price.message!) : undefined}
                disabled={isPending}
                {...register("price", { valueAsNumber: true })}
              />

              <ProviderQuantityInput
                id="quantity"
                required
                min={1}
                label={t("dealer.products.form.quantity")}
                unitLabel={t("dealer.products.form.unit", "وحدة")}
                hint={t("dealer.products.form.stockUnits")}
                value={quantityValue}
                onValueChange={(val) => setValue("quantity", val, { shouldValidate: true })}
                decreaseAriaLabel={t("common.decreaseQuantity")}
                increaseAriaLabel={t("common.increaseQuantity")}
                error={errors.quantity ? t(errors.quantity.message!) : undefined}
                disabled={isPending}
                {...register("quantity", { valueAsNumber: true })}
              />
            </div>
          </div>

          {/* ── Section 3: Vehicle fitment (brand / model / year) ─────────── */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--color-divider)] pb-2">
              <Car className="h-4 w-4 text-[var(--color-brand-orange)]" aria-hidden="true" />
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <h3 className="text-sm font-semibold text-[var(--color-ink-body)]">
                  {t("dealer.products.form.sectionFitment")}{" "}
                  <span className="text-xs font-normal text-[var(--color-muted)]">
                    ({t("common.optional")})
                  </span>
                </h3>
                <span className="text-xs text-[var(--color-muted)]">
                  {t("dealer.products.form.sectionFitmentSubtitle")}
                </span>
              </div>
            </div>

            <ProviderServiceFitmentFields
              value={fitment}
              onChange={setFitment}
              knownBrands={storedProduct?.brands}
              knownModels={storedProduct?.models}
              disabled={isPending}
            />

            {storedProduct && (
              <FitmentClearNotice
                ref={clearNoticeRef}
                cleared={clearedFitment}
                onRestore={() => setFitment(restoreCleared(storedProduct, fitment, clearedFitment))}
                disabled={isPending}
              />
            )}
          </div>

          {/* ── Section 4: Specifications & Additional Details ────────────── */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--color-divider)] pb-2">
              <SlidersHorizontal className="h-4 w-4 text-[var(--color-muted)]" aria-hidden="true" />
              <div className="flex min-w-0 items-baseline gap-2">
                <h3 className="text-sm font-semibold text-[var(--color-ink-body)]">
                  {t("dealer.products.form.sectionDetails")}{" "}
                  <span className="text-xs font-normal text-[var(--color-muted)]">
                    ({t("common.optional")})
                  </span>
                </h3>
                <span className="hidden text-xs text-[var(--color-muted)] sm:inline">
                  {t("dealer.products.form.sectionDetailsSubtitle")}
                </span>
              </div>
            </div>

            <ProviderInput
              id="isCompatibleWith"
              label={t("dealer.products.form.isCompatibleWith")}
              placeholder={t("dealer.products.form.isCompatibleWithPlaceholder")}
              hint={t("dealer.products.form.isCompatibleWithHint")}
              error={errors.isCompatibleWith ? t(errors.isCompatibleWith.message!) : undefined}
              disabled={isPending}
              {...register("isCompatibleWith")}
            />

            <ProviderTextarea
              id="notes"
              label={t("dealer.products.form.notes")}
              placeholder={t("dealer.products.form.notesPlaceholder")}
              hint={t("dealer.products.form.notesHint")}
              rows={3}
              error={errors.notes ? t(errors.notes.message!) : undefined}
              disabled={isPending}
              {...register("notes")}
            />
          </div>

          {/* ── Section 5: Visual Verification & Images ───────────────────── */}
          <div className="space-y-2 border-t border-[var(--color-divider)] pt-4">
            <ProviderServiceImagesPicker
              existingImageRefs={mode === "edit" && product ? product.imageRefs : []}
              removedImageIds={removedImageIds}
              onRemovedImageIdsChange={setRemovedImageIds}
              files={files}
              onFilesChange={(next) => setValue("files", next, { shouldValidate: true })}
              disabled={isPending}
            />
          </div>
        </form>
      </ProviderDialog>

      {pickerOpen && (
        <ServicePicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          existingServiceIds={existingServiceIds}
          onSelect={handleServiceSelect}
        />
      )}
    </>
  );
}
