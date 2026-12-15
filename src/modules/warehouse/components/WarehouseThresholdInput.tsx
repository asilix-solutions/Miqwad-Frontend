import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ProviderQuantityInput } from "@shared/provider-ui";
import { formatFinanceCount } from "@modules/dealer-finance/lib/financeFormat";
import { LOW_STOCK_THRESHOLD_MAX } from "../api/warehouseApi";
import { clampThreshold } from "../lib/warehouseView";

const COMMIT_DELAY_MS = 400;

/**
 * "Low-stock threshold" stepper. The value is sent to all three endpoints, so it
 * commits ~400 ms after the last change to avoid a request per click or keystroke.
 */
export function WarehouseThresholdInput({
  value,
  onCommit,
}: {
  value: number;
  onCommit: (value: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState(value);
  const last = useRef(value);

  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setDraft(value);
    }
  }, [value]);

  useEffect(() => {
    if (draft === last.current) return;
    const timer = window.setTimeout(() => {
      last.current = draft;
      onCommit(draft);
    }, COMMIT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [draft, onCommit]);

  return (
    <div className="w-full sm:w-56">
      <ProviderQuantityInput
        label={t("warehouse.threshold.label")}
        value={draft}
        min={0}
        max={LOW_STOCK_THRESHOLD_MAX}
        unitLabel={t("warehouse.threshold.unit")}
        decreaseAriaLabel={t("warehouse.threshold.decrease")}
        increaseAriaLabel={t("warehouse.threshold.increase")}
        onValueChange={(next) => setDraft(clampThreshold(next))}
        hint={
          draft > 0
            ? t("warehouse.threshold.hint", { count: formatFinanceCount(draft, i18n.language) })
            : t("warehouse.threshold.hintZero")
        }
      />
    </div>
  );
}
