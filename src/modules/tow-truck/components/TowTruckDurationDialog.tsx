/**
 * @file TowTruckDurationDialog.tsx
 * @description «مدة النقل المتوقعة» editor: a from/to range, each side a number
 * stepper plus a unit. Produces the free-text `duration` the backend stores.
 */
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DURATION_MAX_VALUE,
  DURATION_UNITS,
  durationRangeError,
  type DurationRange,
  type DurationUnit,
} from "../lib/orderJourney";

interface Props {
  open: boolean;
  value: DurationRange;
  onOpenChange: (open: boolean) => void;
  onSave: (value: DurationRange) => void;
}

function RangeSide({
  label,
  amount,
  unit,
  invalid,
  describedBy,
  onAmount,
  onUnit,
}: {
  label: string;
  amount: string;
  unit: DurationUnit;
  invalid: boolean;
  describedBy: string;
  onAmount: (value: string) => void;
  onUnit: (value: DurationUnit) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const numeric = Number(amount);
  const step = (delta: number) => {
    const base = Number.isInteger(numeric) ? numeric : 1;
    onAmount(String(Math.min(DURATION_MAX_VALUE, Math.max(1, base + delta))));
  };
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-ink-900 mb-2 text-sm font-bold">{label}</legend>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="bg-ink-50 hover:bg-ink-100 size-11"
            aria-label={t("towTruck.wsDurationIncrease", { side: label })}
            onClick={() => step(1)}
          >
            <Plus size={16} aria-hidden="true" />
          </Button>
          <label htmlFor={id} className="sr-only">
            {t("towTruck.wsDurationAmount", { side: label })}
          </label>
          <input
            id={id}
            value={amount}
            onChange={(event) =>
              onAmount(
                event.target.value
                  .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
                  .replace(/\D/g, "")
                  .slice(0, 3),
              )
            }
            inputMode="numeric"
            dir="ltr"
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className="border-ink-200 text-ink-900 focus-visible:border-brand-blue focus-visible:ring-brand-blue/20 aria-invalid:border-danger-500 h-11 w-16 rounded-[var(--radius-md)] border bg-white text-center text-lg font-bold outline-none focus-visible:ring-[3px]"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="bg-ink-50 hover:bg-ink-100 size-11"
            aria-label={t("towTruck.wsDurationDecrease", { side: label })}
            onClick={() => step(-1)}
          >
            <Minus size={16} aria-hidden="true" />
          </Button>
        </div>
        <Select value={unit} onValueChange={(value) => onUnit(value as DurationUnit)}>
          <SelectTrigger
            className="h-11 min-w-28 flex-1"
            aria-label={t("towTruck.wsDurationUnit", { side: label })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DURATION_UNITS.map((option) => (
              <SelectItem key={option} value={option}>
                {t(`towTruck.wsUnit_${option}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </fieldset>
  );
}

export function TowTruckDurationDialog({ open, value, onOpenChange, onSave }: Props) {
  const { t, i18n } = useTranslation();
  const hintId = useId();
  const [from, setFrom] = useState(String(value.from));
  const [fromUnit, setFromUnit] = useState<DurationUnit>(value.fromUnit);
  const [to, setTo] = useState(String(value.to));
  const [toUnit, setToUnit] = useState<DurationUnit>(value.toUnit);
  const [submitted, setSubmitted] = useState(false);

  const draft: DurationRange = { from: Number(from), fromUnit, to: Number(to), toUnit };
  const error = durationRangeError(draft);
  const showError = submitted && error;

  const reset = () => {
    setFrom(String(value.from));
    setFromUnit(value.fromUnit);
    setTo(String(value.to));
    setToUnit(value.toUnit);
    setSubmitted(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent size="lg" dir={i18n.dir()} className="gap-5 rounded-2xl border-0 bg-white">
        <DialogHeader className="pe-8 text-start sm:text-start">
          <DialogTitle className="text-brand-blue text-lg font-bold">
            {t("towTruck.wsDurationTitle")}
          </DialogTitle>
          <DialogDescription id={hintId} className="text-ink-500 text-xs">
            {t("towTruck.wsDurationHint")}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(true);
            if (error) return;
            onSave(draft);
            onOpenChange(false);
          }}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <RangeSide
              label={t("towTruck.wsDurationFrom")}
              amount={from}
              unit={fromUnit}
              invalid={!!showError}
              describedBy={hintId}
              onAmount={setFrom}
              onUnit={setFromUnit}
            />
            <RangeSide
              label={t("towTruck.wsDurationTo")}
              amount={to}
              unit={toUnit}
              invalid={!!showError}
              describedBy={hintId}
              onAmount={setTo}
              onUnit={setToUnit}
            />
          </div>
          <p className="text-danger-600 min-h-4 text-xs" role="alert">
            {showError ? t(`towTruck.ws_${error}`) : ""}
          </p>
          <DialogFooter className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button type="submit" className="w-full">
              {t("towTruck.wsDurationSave")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => onOpenChange(false)}
            >
              {t("towTruck.wsCancel")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
