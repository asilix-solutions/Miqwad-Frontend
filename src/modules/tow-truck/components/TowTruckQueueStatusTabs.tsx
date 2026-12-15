/**
 * @file TowTruckQueueStatusTabs.tsx
 * @description Order-status filter of the tow orders list, shown as tabs above
 * the table: status is the main way operators split their work, so it sits on
 * its own line, apart from the date refinements. Applied by the backend
 * (`Status` on GET /api/Orders); the value lives in the URL.
 */
import { useTranslation } from "react-i18next";
import { STATUS_FILTERS, type QueueStatus } from "../lib/queueFilters";

interface Props {
  value: QueueStatus;
  onChange: (status: QueueStatus) => void;
}

export function TowTruckQueueStatusTabs({ value, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <div className="tow-ql-status" role="group" aria-label={t("towTruck.fltStatus")}>
      {STATUS_FILTERS.map((status) => (
        <button
          key={status}
          type="button"
          className="tow-ql-status-tab"
          data-status={status}
          aria-pressed={value === status}
          onClick={() => onChange(status)}
        >
          {status !== "all" && <span className="tow-ql-status-dot" aria-hidden="true" />}
          {t(`towTruck.fltStatus_${status}`)}
        </button>
      ))}
    </div>
  );
}
