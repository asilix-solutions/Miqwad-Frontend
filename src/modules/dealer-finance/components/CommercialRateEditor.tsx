/**
 * Admin editor for a dealer's Miqwad commission: a dialog on tablet/desktop,
 * a bottom sheet on phones. `PUT /CommercialRates/dealer/{id}` creates or
 * updates. Changing an existing rate or its status asks for confirmation
 * first (new orders only). No optimistic state: the card shows what the
 * server returns; an uncertain outcome re-reads instead of inviting a resubmit.
 */
import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useForm, useWatch } from "react-hook-form";
import { AlertTriangle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ProviderDialog, ProviderInput } from "@shared/provider-ui";
import { useToast } from "@shared/components/ui/toastContext";
import type { CommercialRate } from "../types";
import { useUpsertCommercialRateMutation } from "../hooks/useCommercialRateQueries";
import {
  PREVIEW_DEALER_PRICE,
  commissionPreview,
  needsChangeConfirmation,
  parseRateInput,
  rateInputDefault,
  rateInputError,
} from "../lib/commercialRateForm";
import { formatFinanceMoneyText, formatFinancePercent } from "../lib/financeFormat";
import { isUncertainWriteOutcome } from "../lib/financeErrors";
import { FinanceInlineError } from "./FinanceErrorPanel";

const PHONE_QUERY = "(max-width: 639px)";

function subscribePhone(onChange: () => void) {
  const media = window.matchMedia(PHONE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

interface FormValues {
  rate: string;
  isActive: boolean;
}

interface CommercialRateEditorProps {
  dealerId: number;
  dealerName: string;
  /** `null` = no record yet (first configuration). */
  current: CommercialRate | null;
  onClose: () => void;
}

export function CommercialRateEditor({
  dealerId,
  dealerName,
  current,
  onClose,
}: CommercialRateEditorProps) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const isPhone = useIsPhone();
  const uid = useId();
  const mutation = useUpsertCommercialRateMutation();
  const [pending, setPending] = useState<{ rate: number; isActive: boolean } | null>(null);
  const form = useForm<FormValues>({
    mode: "onChange",
    defaultValues: { rate: rateInputDefault(current), isActive: current?.isActive ?? true },
  });
  const rateText = useWatch({ control: form.control, name: "rate" });
  const isActive = useWatch({ control: form.control, name: "isActive" });
  const typedRate = parseRateInput(rateText ?? "");
  const outcomeUncertain = mutation.isError && isUncertainWriteOutcome(mutation.error);
  const percent = (value: number) => formatFinancePercent(value, i18n.language);

  const close = () => {
    if (!mutation.isPending) onClose();
  };

  const save = (next: { rate: number; isActive: boolean }) => {
    mutation.mutate(
      { dealerId, ...next },
      {
        onSuccess: (result) => {
          toast.success(result.message ?? t("dealerFinance.commercialRate.editor.success"));
          onClose();
        },
        onError: () => setPending(null),
      },
    );
  };

  const submit = form.handleSubmit((values) => {
    const rate = parseRateInput(values.rate);
    if (rate === null) return;
    const next = { rate, isActive: values.isActive };
    if (needsChangeConfirmation(current, next)) setPending(next);
    else save(next);
  });

  const title = t(
    current
      ? "dealerFinance.commercialRate.editor.titleEdit"
      : "dealerFinance.commercialRate.editor.titleSet",
  );
  const description = t("dealerFinance.commercialRate.editor.description");
  const rateError = form.formState.errors.rate?.message;

  const body: ReactNode = pending ? (
    <ConfirmStep
      lines={[
        current && current.rate !== pending.rate
          ? t("dealerFinance.commercialRate.editor.confirmRate", {
              from: percent(current.rate),
              to: percent(pending.rate),
            })
          : null,
        current && current.isActive !== pending.isActive
          ? pending.isActive
            ? t("dealerFinance.commercialRate.editor.confirmActivate", {
                rate: percent(pending.rate),
              })
            : t("dealerFinance.commercialRate.editor.confirmDeactivate")
          : null,
      ]}
      isSaving={mutation.isPending}
      onBack={() => setPending(null)}
      onConfirm={() => save(pending)}
    />
  ) : (
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-sm">
        <span className="min-w-0">
          <span className="block text-xs text-[var(--color-muted)]">
            {t("dealerFinance.commercialRate.editor.dealer")}
          </span>
          <bdi className="font-semibold break-words text-[var(--color-ink-body)]">{dealerName}</bdi>
        </span>
        <span className="text-xs text-[var(--color-muted)] tabular-nums">
          {t("dealerFinance.commercialRate.editor.dealerId", { id: dealerId })}
        </span>
        {current && (
          <span className="w-full text-xs text-[var(--color-ink-secondary)]">
            {t("dealerFinance.commercialRate.editor.currentRate", { rate: percent(current.rate) })}
            {" · "}
            {t(
              current.isActive
                ? "dealerFinance.commercialRate.active"
                : "dealerFinance.commercialRate.inactive",
            )}
          </span>
        )}
      </div>

      <ProviderInput
        id={`${uid}-rate`}
        label={t("dealerFinance.commercialRate.editor.rateLabel")}
        required
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="15.00"
        dir="ltr"
        className="h-11 text-start tabular-nums"
        trailingIcon={<span className="text-sm font-semibold text-[var(--color-muted)]">%</span>}
        adornmentDir="ltr"
        hint={t("dealerFinance.commercialRate.editor.helper")}
        error={
          rateError ? t(`dealerFinance.commercialRate.editor.validation.${rateError}`) : undefined
        }
        disabled={mutation.isPending}
        {...form.register("rate", { validate: (value) => rateInputError(value) ?? true })}
      />

      <label
        htmlFor={`${uid}-active`}
        className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-[var(--radius-md)] border border-[var(--color-divider)] p-3"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-[var(--color-ink-body)]">
            {t("dealerFinance.commercialRate.editor.activeLabel")}
          </span>
          <span className="block text-xs text-[var(--color-muted)]">
            {t("dealerFinance.commercialRate.editor.activeHint")}
          </span>
        </span>
        <Switch
          id={`${uid}-active`}
          checked={isActive}
          onCheckedChange={(value) => form.setValue("isActive", value, { shouldDirty: true })}
          disabled={mutation.isPending}
          dir="ltr"
        />
      </label>

      <CommissionPreviewTable rate={typedRate} isActive={isActive} />

      {mutation.isError &&
        (outcomeUncertain ? (
          <p
            role="alert"
            className="border-warning-500/30 bg-warning-50 text-ink-700 flex items-start gap-2 rounded-[var(--radius-md)] border p-3 text-sm"
          >
            <AlertTriangle aria-hidden className="text-warning-500 mt-0.5 size-4 shrink-0" />
            {t("dealerFinance.commercialRate.editor.uncertain")}
          </p>
        ) : (
          <FinanceInlineError error={mutation.error} />
        ))}

      <div className="flex flex-col-reverse gap-2 border-t border-[var(--color-divider)] pt-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={mutation.isPending}
          onClick={close}
        >
          {t("dealerFinance.commercialRate.editor.cancel")}
        </Button>
        {!outcomeUncertain && (
          <Button type="submit" className="h-11" disabled={mutation.isPending}>
            {mutation.isPending
              ? t("dealerFinance.commercialRate.editor.saving")
              : t("dealerFinance.commercialRate.editor.save")}
          </Button>
        )}
      </div>
    </form>
  );

  const shownTitle = pending ? t("dealerFinance.commercialRate.editor.confirmTitle") : title;

  if (isPhone) {
    return (
      <Sheet open onOpenChange={(open) => !open && close()}>
        <SheetContent
          side="bottom"
          dir={i18n.dir()}
          className="max-h-[92vh] gap-4 overflow-y-auto px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="pe-8">
            <SheetTitle className="text-lg font-bold">{shownTitle}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          {body}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <ProviderDialog
      open
      onOpenChange={(open) => !open && close()}
      title={shownTitle}
      description={description}
      size="md"
      blurBackdrop
    >
      <div dir={i18n.dir()}>{body}</div>
    </ProviderDialog>
  );
}

function CommissionPreviewTable({ rate, isActive }: { rate: number | null; isActive: boolean }) {
  const { t, i18n } = useTranslation();
  const money = (value: number) => formatFinanceMoneyText(value, i18n.language);
  const preview = rate === null ? null : commissionPreview(rate);
  const caption = t("dealerFinance.commercialRate.editor.previewCaption", {
    price: money(PREVIEW_DEALER_PRICE),
  });

  return (
    <section
      aria-label={t("dealerFinance.commercialRate.editor.previewTitle")}
      className="space-y-2 rounded-[var(--radius-md)] border border-dashed border-[var(--color-divider)] p-3"
    >
      <p className="flex items-center gap-2 text-xs font-semibold text-[var(--color-ink-secondary)]">
        <Info aria-hidden className="size-4 text-[var(--color-brand-blue)]" />
        {t("dealerFinance.commercialRate.editor.previewTitle")} · {caption}
      </p>
      {preview ? (
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="text-xs text-[var(--color-muted)]">
              <th scope="col" className="py-1 text-start font-medium">
                {t("dealerFinance.commercialRate.editor.previewDescription")}
              </th>
              <th scope="col" className="py-1 text-end font-medium">
                {t("dealerFinance.commercialRate.editor.previewAmount")}
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            <PreviewRow
              label={t("dealerFinance.commercialRate.editor.previewDealerPrice")}
              value={money(preview.dealerPrice)}
            />
            <PreviewRow
              label={t("dealerFinance.commercialRate.editor.previewRate")}
              value={formatFinancePercent(preview.rate, i18n.language)}
            />
            <PreviewRow
              label={t("dealerFinance.commercialRate.editor.previewCommission")}
              value={money(preview.commission)}
            />
            <PreviewRow
              label={t("dealerFinance.commercialRate.editor.previewCustomerPrice")}
              value={money(preview.customerPriceBeforeVat)}
              strong
            />
            <PreviewRow
              label={t("dealerFinance.commercialRate.editor.previewDealerReceives")}
              value={money(preview.dealerPrice)}
            />
          </tbody>
        </table>
      ) : (
        <p className="text-xs text-[var(--color-muted)]">
          {t("dealerFinance.commercialRate.editor.previewEmpty")}
        </p>
      )}
      {!isActive && (
        <p className="text-warning-500 text-xs font-medium">
          {t("dealerFinance.commercialRate.editor.previewInactive")}
        </p>
      )}
    </section>
  );
}

function PreviewRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <tr className="border-t border-[var(--color-divider)]">
      <th scope="row" className="py-1.5 text-start font-normal text-[var(--color-ink-secondary)]">
        {label}
      </th>
      <td
        className={
          strong
            ? "py-1.5 text-end font-bold text-[var(--color-ink-body)]"
            : "py-1.5 text-end text-[var(--color-ink-body)]"
        }
      >
        <bdi>{value}</bdi>
      </td>
    </tr>
  );
}

function ConfirmStep({
  lines,
  isSaving,
  onBack,
  onConfirm,
}: {
  lines: (string | null)[];
  isSaving: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div className="space-y-2 text-sm text-[var(--color-ink-body)]">
        {lines
          .filter((line): line is string => Boolean(line))
          .map((line) => (
            <p key={line} className="font-semibold">
              <bdi>{line}</bdi>
            </p>
          ))}
      </div>
      <p className="border-warning-500/30 bg-warning-50 text-ink-700 flex items-start gap-2 rounded-[var(--radius-md)] border p-3 text-sm">
        <Info aria-hidden className="text-warning-500 mt-0.5 size-4 shrink-0" />
        {t("dealerFinance.commercialRate.editor.confirmFutureOnly")}
      </p>
      <div className="flex flex-col-reverse gap-2 border-t border-[var(--color-divider)] pt-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={isSaving}
          onClick={onBack}
        >
          {t("dealerFinance.commercialRate.editor.back")}
        </Button>
        <Button type="button" className="h-11" disabled={isSaving} onClick={onConfirm}>
          {isSaving
            ? t("dealerFinance.commercialRate.editor.saving")
            : t("dealerFinance.commercialRate.editor.confirm")}
        </Button>
      </div>
    </div>
  );
}
