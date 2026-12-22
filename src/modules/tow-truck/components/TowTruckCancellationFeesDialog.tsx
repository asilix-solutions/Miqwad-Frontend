/**
 * Admin editor for the cancellation fee rules (`/cancellation-fee-rules`).
 * One row per status that can carry a rule (InWaiting, Ready, Shipped): the
 * percentage Miqwad keeps when a paid request is cancelled without a typed fee.
 * Each row saves on its own (PUT is idempotent), then the list is read again so
 * the row always shows what the server holds. No optimistic state.
 */
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, CheckCircle2, Percent, RefreshCw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { AppError } from "@shared/types/api";
import { orderStatusFromNumber } from "@modules/orders/lib/orderEnums";
import {
  FEE_RULE_STATUSES,
  parseFeePercentage,
  type CancellationFeeRule,
  type FeeRuleStatus,
} from "../api/cancellationFeeRulesApi";
import {
  useCancellationFeeRulesQuery,
  useSetCancellationFeeRuleMutation,
} from "../hooks/useCancellationFeeRules";
import { normalizeArabicNumerals } from "../lib/dispatchModel";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TRANSPORT_MESSAGE =
  /^(Request failed with status code \d+|Network Error|timeout of \d+ms exceeded)$/;

/** The backend's localised text for a 400 (bad percentage); otherwise generic. */
function saveErrorText(error: unknown): string | null {
  if (!(error instanceof AppError) || error.status !== 400) return null;
  const text = error.errors?.length ? error.errors.join(" ") : error.message?.trim();
  return text && !TRANSPORT_MESSAGE.test(text) ? text : null;
}

interface RowProps {
  status: FeeRuleStatus;
  rule: CancellationFeeRule | null;
  /** This row was the last one saved (kept by the parent across re-reads). */
  justSaved: boolean;
  onSaved: () => void;
  onEdit: () => void;
}

function FeeRuleRow({ status, rule, justSaved, onSaved, onEdit }: RowProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const mutation = useSetCancellationFeeRuleMutation();
  const [input, setInput] = useState(rule ? String(rule.percentage) : "");
  const [active, setActive] = useState(rule?.isActive ?? true);
  const [touched, setTouched] = useState(false);
  const percentage = parseFeePercentage(input);
  const dirty = rule
    ? percentage !== rule.percentage || active !== rule.isActive
    : input.trim() !== "";
  const invalid = percentage === null && (touched || (!rule && input.trim() !== ""));
  const statusName = t(`towTruck.fltStatus_${orderStatusFromNumber(status)}`);
  const hint = !rule
    ? t("towTruck.feeRuleNotSet")
    : !rule.isActive
      ? t("towTruck.feeRuleInactive")
      : t("towTruck.feeRuleActiveHint", { percent: rule.percentage });
  const saved = justSaved && !dirty;

  const save = () => {
    setTouched(true);
    if (percentage === null || mutation.isPending) return;
    mutation.mutate({ orderStatus: status, percentage, isActive: active }, { onSuccess: onSaved });
  };
  const edit = (next: () => void) => {
    if (mutation.isError) mutation.reset();
    onEdit();
    next();
  };

  return (
    <li className="border-ink-100 space-y-2 border-b py-4 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-32 flex-1">
          <p className="text-ink-900 text-sm font-bold">{statusName}</p>
          <p className="text-ink-500 text-xs">{hint}</p>
        </div>
        <div className="focus-within:border-brand-blue focus-within:ring-brand-blue/15 has-[input[aria-invalid=true]]:border-danger-500 border-ink-200 flex h-10 w-24 items-center gap-1.5 rounded-[10px] border bg-white px-3 focus-within:ring-[3px]">
          <input
            id={inputId}
            value={input}
            onChange={(event) => edit(() => setInput(normalizeArabicNumerals(event.target.value)))}
            onBlur={() => setTouched(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter") save();
            }}
            disabled={mutation.isPending}
            inputMode="decimal"
            dir="ltr"
            autoComplete="off"
            placeholder="0"
            aria-label={t("towTruck.feeRulePercentLabel", { status: statusName })}
            aria-invalid={invalid}
            aria-describedby={`${inputId}-feedback`}
            className="text-brand-blue placeholder:text-ink-300 w-full min-w-0 bg-transparent text-base font-bold outline-none disabled:cursor-not-allowed"
          />
          <Percent className="text-ink-500 size-3.5 shrink-0" aria-hidden="true" />
        </div>
        <label className="text-ink-700 flex cursor-pointer items-center gap-2 text-xs">
          <Switch
            checked={active}
            onCheckedChange={(checked) => edit(() => setActive(checked))}
            disabled={mutation.isPending}
          />
          {t("towTruck.feeRuleActive")}
        </label>
        <Button
          type="button"
          size="sm"
          className="min-w-20"
          loading={mutation.isPending}
          disabled={!dirty || percentage === null}
          onClick={save}
        >
          {t("towTruck.feeRuleSave")}
        </Button>
      </div>
      <p id={`${inputId}-feedback`} className="min-h-4 text-xs" aria-live="polite">
        {invalid ? (
          <span className="text-danger-600">{t("towTruck.feeRuleInvalid")}</span>
        ) : mutation.isError ? (
          <span className="text-danger-600 flex items-center gap-1.5">
            <AlertCircle size={13} aria-hidden="true" />
            {saveErrorText(mutation.error) ?? t("towTruck.feeRuleSaveFailed")}
          </span>
        ) : saved ? (
          <span className="text-ink-700 flex items-center gap-1.5">
            <CheckCircle2 size={13} className="text-success-500" aria-hidden="true" />
            {t("towTruck.feeRuleSaved")}
          </span>
        ) : null}
      </p>
    </li>
  );
}

export function TowTruckCancellationFeesDialog({ open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation();
  const rules = useCancellationFeeRulesQuery(open);
  const [savedStatus, setSavedStatus] = useState<FeeRuleStatus | null>(null);
  const changeOpen = (next: boolean) => {
    if (!next) setSavedStatus(null);
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent size="md" className="gap-4 rounded-2xl border-0 bg-white" dir={i18n.dir()}>
        <DialogHeader className="pe-8 text-start sm:text-start">
          <div className="flex items-center gap-3">
            <div className="bg-brand-blue/10 text-brand-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <Percent size={20} aria-hidden="true" />
            </div>
            <DialogTitle className="text-brand-blue text-lg font-bold">
              {t("towTruck.feeRulesTitle")}
            </DialogTitle>
          </div>
          <DialogDescription className="text-ink-500 text-sm leading-relaxed">
            {t("towTruck.feeRulesDescription")}
          </DialogDescription>
        </DialogHeader>

        {rules.isPending ? (
          <div className="space-y-3 py-2" role="status" aria-label={t("towTruck.loading")}>
            {FEE_RULE_STATUSES.map((status) => (
              <div key={status} className="bg-ink-50 h-14 animate-pulse rounded-xl" />
            ))}
          </div>
        ) : rules.isError ? (
          <div
            className="border-danger-200 bg-danger-50 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
            role="alert"
          >
            <p className="text-danger-700 text-sm font-bold">{t("towTruck.feeRulesLoadFailed")}</p>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              loading={rules.isFetching}
              onClick={() => void rules.refetch()}
            >
              {!rules.isFetching && <RefreshCw size={13} aria-hidden="true" />}
              {t("towTruck.retry")}
            </Button>
          </div>
        ) : (
          <ul aria-label={t("towTruck.feeRulesTitle")}>
            {FEE_RULE_STATUSES.map((status) => {
              const rule = rules.data.find((item) => item.orderStatus === status) ?? null;
              // A new server value re-seeds the row's draft.
              const version = rule
                ? `${rule.percentage}:${rule.isActive}:${rule.updatedAt}`
                : "none";
              return (
                <FeeRuleRow
                  key={`${status}:${version}`}
                  status={status}
                  rule={rule}
                  justSaved={savedStatus === status}
                  onSaved={() => setSavedStatus(status)}
                  onEdit={() => setSavedStatus((current) => (current === status ? null : current))}
                />
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
