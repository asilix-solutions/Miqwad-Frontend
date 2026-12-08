import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, HandCoins } from "lucide-react";
import {
  ProviderCurrencyInput,
  ProviderDialog,
  ProviderInput,
  ProviderSkeleton,
  ProviderTextarea,
} from "@shared/provider-ui";
import { FileUpload } from "@shared/components/ui/fileUpload";
import { Button } from "@/components/ui/button";
import { useToast } from "@shared/components/ui/toastContext";
import type { DealerBalance, DealerPayoutDetail } from "../types";
import { useDealerBalanceQuery } from "../hooks/useDealerFinanceQueries";
import { useCreatePayoutMutation } from "../hooks/useDealerPayoutMutations";
import { formatFinanceMoneyText } from "../lib/financeFormat";
import {
  RECEIPT_ACCEPT,
  RECEIPT_PDF_MAX_BYTES,
  createPayoutFormSchema,
  parseAmountInput,
  toDateTimeLocal,
  type PayoutFormValues,
} from "../lib/payoutForm";
import { isUncertainWriteOutcome } from "../lib/financeErrors";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel, FinanceInlineError } from "./FinanceErrorPanel";
import { FinanceAllocationsTable } from "./FinanceAllocationsTable";

interface RecordPayoutDialogProps {
  open: boolean;
  dealerId: number;
  dealerName: string;
  onClose: () => void;
}

/**
 * Admin records a bank transfer already made to a dealer (guide §4.3).
 * Loads the live balance first, defaults the amount to it, blocks amounts above
 * it and future dates, and finally shows the server's allocations.
 */
export function RecordPayoutDialog({
  open,
  dealerId,
  dealerName,
  onClose,
}: RecordPayoutDialogProps) {
  const { t } = useTranslation();
  const balance = useDealerBalanceQuery({ kind: "admin", dealerId }, open);
  const [result, setResult] = useState<DealerPayoutDetail | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const close = () => {
    if (submitting) return;
    setResult(null);
    onClose();
  };

  return (
    <ProviderDialog
      open={open}
      onOpenChange={(next) => !next && close()}
      title={
        result
          ? t("dealerFinance.recordPayout.successTitle")
          : t("dealerFinance.recordPayout.title")
      }
      description={result ? undefined : t("dealerFinance.recordPayout.description")}
      size="lg"
      blurBackdrop
    >
      {result ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-[var(--radius-md)] bg-[var(--color-success-50)] p-3">
            <CheckCircle2
              aria-hidden
              className="h-6 w-6 shrink-0 text-[var(--color-success-500)]"
            />
            <p className="text-sm text-[var(--color-ink-body)]">
              <FinanceMoney value={result.amount} className="font-bold" /> ·{" "}
              <bdi>{result.reference ?? t("dealerFinance.payouts.noReference")}</bdi>
            </p>
          </div>
          <p className="text-sm text-[var(--color-ink-secondary)]">
            {t("dealerFinance.recordPayout.successDescription")}
          </p>
          <FinanceAllocationsTable allocations={result.allocations} />
          <div className="flex justify-end">
            <Button type="button" onClick={close}>
              {t("dealerFinance.recordPayout.done")}
            </Button>
          </div>
        </div>
      ) : balance.isError ? (
        <FinanceErrorPanel error={balance.error} onRetry={() => void balance.refetch()} />
      ) : !balance.data ? (
        <div className="space-y-3" role="status">
          <p className="text-sm text-[var(--color-muted)]">
            {t("dealerFinance.recordPayout.loadingBalance")}
          </p>
          <ProviderSkeleton variant="block" width="100%" height={56} />
          <ProviderSkeleton variant="block" width="100%" height={56} />
        </div>
      ) : (
        <PayoutForm
          key={balance.data.dealerId}
          balance={balance.data}
          dealerName={dealerName}
          onCancel={close}
          onSubmittingChange={setSubmitting}
          onRecorded={setResult}
        />
      )}
    </ProviderDialog>
  );
}

function PayoutForm({
  balance,
  dealerName,
  onCancel,
  onSubmittingChange,
  onRecorded,
}: {
  balance: DealerBalance;
  dealerName: string;
  onCancel: () => void;
  onSubmittingChange: (submitting: boolean) => void;
  onRecorded: (payout: DealerPayoutDetail) => void;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const mutation = useCreatePayoutMutation();
  const uid = useId();
  const schema = useMemo(() => createPayoutFormSchema(balance.balanceDue), [balance.balanceDue]);
  const nothingDue = balance.balanceDue <= 0;
  // The payout may already exist: never offer an immediate resubmit.
  const outcomeUncertain = mutation.isError && isUncertainWriteOutcome(mutation.error);
  const balanceText = formatFinanceMoneyText(balance.balanceDue, i18n.language);
  const form = useForm<PayoutFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: nothingDue ? "" : balance.balanceDue.toFixed(2),
      paidAt: toDateTimeLocal(new Date()),
      reference: "",
      notes: "",
      receipt: null,
    },
  });
  const fieldError = (name: keyof PayoutFormValues) => {
    const message = form.formState.errors[name]?.message;
    return message
      ? t(`dealerFinance.recordPayout.validation.${message}`, { amount: balanceText })
      : undefined;
  };

  const submit = form.handleSubmit((values) => {
    const amount = parseAmountInput(values.amount);
    if (amount === null) return;
    onSubmittingChange(true);
    mutation.mutate(
      {
        dealerId: balance.dealerId,
        amount,
        paidAt: new Date(values.paidAt),
        reference: values.reference.trim(),
        notes: values.notes.trim() || undefined,
        receipt: values.receipt ?? undefined,
      },
      {
        onSuccess: (payout) => {
          toast.success(t("dealerFinance.recordPayout.success"));
          onRecorded(payout);
        },
        onSettled: () => onSubmittingChange(false),
      },
    );
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-sm">
        <span className="flex items-center gap-2 text-[var(--color-ink-secondary)]">
          <HandCoins aria-hidden className="size-4" />
          <bdi>{t("dealerFinance.recordPayout.dealer", { name: dealerName })}</bdi>
        </span>
        <span className="font-semibold text-[var(--color-ink-body)]">
          {t("dealerFinance.balance.balanceDue")}: <FinanceMoney value={balance.balanceDue} />
        </span>
      </div>

      {nothingDue ? (
        <p role="status" className="text-sm text-[var(--color-muted)]">
          {t("dealerFinance.recordPayout.nothingDue")}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ProviderCurrencyInput
              id={`${uid}-amount`}
              label={t("dealerFinance.recordPayout.amount")}
              required
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max={balance.balanceDue.toFixed(2)}
              dir="ltr"
              hint={t("dealerFinance.recordPayout.amountHint")}
              error={fieldError("amount")}
              disabled={mutation.isPending}
              {...form.register("amount")}
            />
            <ProviderInput
              id={`${uid}-paidAt`}
              type="datetime-local"
              label={t("dealerFinance.recordPayout.paidAt")}
              required
              max={toDateTimeLocal(new Date())}
              hint={t("dealerFinance.recordPayout.paidAtHint")}
              error={fieldError("paidAt")}
              disabled={mutation.isPending}
              {...form.register("paidAt")}
            />
          </div>
          <ProviderInput
            id={`${uid}-reference`}
            label={t("dealerFinance.recordPayout.reference")}
            required
            maxLength={100}
            dir="auto"
            error={fieldError("reference")}
            disabled={mutation.isPending}
            {...form.register("reference")}
          />
          <ProviderTextarea
            id={`${uid}-notes`}
            label={t("dealerFinance.recordPayout.notes")}
            maxLength={500}
            rows={3}
            dir="auto"
            error={fieldError("notes")}
            disabled={mutation.isPending}
            {...form.register("notes")}
          />
          <Controller
            control={form.control}
            name="receipt"
            render={({ field }) => (
              <div className="space-y-1">
                <FileUpload
                  label={t("dealerFinance.recordPayout.receipt")}
                  acceptedFormatsHint={t("dealerFinance.recordPayout.receiptHint")}
                  accept={RECEIPT_ACCEPT}
                  maxSizeBytes={RECEIPT_PDF_MAX_BYTES}
                  picked={field.value ? { name: field.value.name, size: field.value.size } : null}
                  onPick={(picked) => field.onChange(picked.file)}
                  onRemove={() => field.onChange(null)}
                />
                {fieldError("receipt") && (
                  <p role="alert" className="text-xs text-[var(--color-danger-500)]">
                    {fieldError("receipt")}
                  </p>
                )}
              </div>
            )}
          />
        </>
      )}

      {mutation.isError &&
        (outcomeUncertain ? (
          <p
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--color-warning-200)] bg-[var(--color-warning-50)] p-3 text-sm text-[var(--color-ink-body)]"
          >
            {t("dealerFinance.recordPayout.uncertain")}
          </p>
        ) : (
          <FinanceInlineError error={mutation.error} />
        ))}

      <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--color-divider)] pt-4">
        <Button type="button" variant="outline" disabled={mutation.isPending} onClick={onCancel}>
          {outcomeUncertain
            ? t("dealerFinance.recordPayout.checkPayouts")
            : t("dealerFinance.actions.cancel")}
        </Button>
        {!nothingDue && !outcomeUncertain && (
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending
              ? t("dealerFinance.recordPayout.submitting")
              : t("dealerFinance.recordPayout.submit")}
          </Button>
        )}
      </div>
    </form>
  );
}
