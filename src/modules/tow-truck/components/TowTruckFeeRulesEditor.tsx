/**
 * Admin editor for the cancellation fee rules (`/cancellation-fee-rules`), shown
 * in Settings. One row per status that can carry a rule (InWaiting, Ready,
 * Shipped): the percentage Miqwad keeps when a paid request is cancelled without
 * a typed fee. Each row saves on its own (PUT is idempotent), then the list is
 * read again so the row shows what the server holds. No optimistic state.
 */
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, CheckCircle2, Percent } from "lucide-react";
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
import { useSetCancellationFeeRuleMutation } from "../hooks/useCancellationFeeRules";
import { normalizeArabicNumerals } from "../lib/dispatchModel";
import { TowTruckFeeRulesFrame } from "./TowTruckFeeRulesList";

/** Tells the page which edits would be lost by leaving. Must be a stable function. */
type ReportUnsaved = (key: string, unsaved: boolean) => void;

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
  onUnsavedChange: ReportUnsaved;
}

function FeeRuleRow({ status, rule, justSaved, onSaved, onEdit, onUnsavedChange }: RowProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const mutation = useSetCancellationFeeRuleMutation();
  const [input, setInput] = useState(rule ? String(rule.percentage) : "");
  const [active, setActive] = useState(rule?.isActive ?? true);
  const [touched, setTouched] = useState(false);
  // What the server confirmed on save, until the re-read replaces this row. If that
  // read fails, edits must still be compared with it, not with the older rate.
  const [confirmed, setConfirmed] = useState<Pick<
    CancellationFeeRule,
    "percentage" | "isActive"
  > | null>(null);
  const current = confirmed ?? rule;
  const percentage = parseFeePercentage(input);
  const dirty = current
    ? percentage !== current.percentage || active !== current.isActive
    : input.trim() !== "";
  const invalid = percentage === null && (touched || (!current && input.trim() !== ""));
  const statusName = t(`towTruck.fltStatus_${orderStatusFromNumber(status)}`);
  const hint = !current
    ? t("towTruck.feeRuleNotSet")
    : !current.isActive
      ? t("towTruck.feeRuleInactive")
      : t("towTruck.feeRuleActiveHint", { percent: current.percentage });

  const leaveWarning = dirty || mutation.isPending;
  useEffect(() => {
    onUnsavedChange(`fee-${status}`, leaveWarning);
    return () => onUnsavedChange(`fee-${status}`, false);
  }, [leaveWarning, onUnsavedChange, status]);

  const save = () => {
    setTouched(true);
    if (!dirty || percentage === null || mutation.isPending) return;
    // The re-read can remount this row first, and `mutate` callbacks would then be skipped.
    const next = { percentage, isActive: active };
    mutation.mutateAsync({ orderStatus: status, ...next }).then(
      () => {
        setConfirmed(next);
        onSaved();
      },
      () => undefined,
    );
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
        ) : justSaved ? (
          <span className="text-ink-700 flex items-center gap-1.5">
            <CheckCircle2 size={13} className="text-success-500" aria-hidden="true" />
            {t("towTruck.feeRuleSaved")}
          </span>
        ) : null}
      </p>
    </li>
  );
}

interface Props {
  onUnsavedChange: ReportUnsaved;
}

export function TowTruckFeeRulesEditor({ onUnsavedChange }: Props) {
  const { t } = useTranslation();
  const [savedStatus, setSavedStatus] = useState<FeeRuleStatus | null>(null);

  return (
    <TowTruckFeeRulesFrame>
      {(rules) => (
        <ul aria-label={t("towTruck.feeRulesTitle")}>
          {FEE_RULE_STATUSES.map((status) => {
            const rule = rules.find((item) => item.orderStatus === status) ?? null;
            // A new server value re-seeds the row's draft.
            const version = rule ? `${rule.percentage}:${rule.isActive}:${rule.updatedAt}` : "none";
            return (
              <FeeRuleRow
                key={`${status}:${version}`}
                status={status}
                rule={rule}
                justSaved={savedStatus === status}
                onSaved={() => setSavedStatus(status)}
                onEdit={() => setSavedStatus((current) => (current === status ? null : current))}
                onUnsavedChange={onUnsavedChange}
              />
            );
          })}
        </ul>
      )}
    </TowTruckFeeRulesFrame>
  );
}
