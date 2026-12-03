/**
 * @file TowTruckInterCityDispatchSection.tsx
 * @description Dedicated Carrier Assignment & Logistics Operations Section for InterCity Workspace.
 * Preserves all backend mutation contracts and hooks (initial assignment, driver removal,
 * driver account suspension/restoration), strictly enforces the Paid InterCity assignment safeguard,
 * and presents driver operations with long-distance carrier terminology.
 */
import { useTranslation } from "react-i18next";
import { Truck } from "lucide-react";
import type { TowTruckOrder } from "../lib/towTruckModel";
import type { DriverOperations } from "../hooks/useDriverOperations";
import { TowTruckDispatch } from "./TowTruckDispatch";
import { TowTruckDriverOperations } from "./TowTruckDriverOperations";
import { TowTruckAssignmentBadge } from "./TowTruckStatusBadge";

interface Props {
  order: TowTruckOrder;
  stale: boolean;
  operations: DriverOperations;
  onAssignmentDirtyChange: (dirty: boolean) => void;
  onAssignmentBusyChange: (busy: boolean) => void;
  onAccountDirtyChange: (dirty: boolean) => void;
}

export function TowTruckInterCityDispatchSection({
  order,
  stale,
  operations,
  onAssignmentDirtyChange,
  onAssignmentBusyChange,
  onAccountDirtyChange,
}: Props) {
  const { t } = useTranslation();

  return (
    <section className="border-ink-200 space-y-5 rounded-2xl border bg-white p-5 shadow-xs lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-ink-900 flex items-center gap-2 text-sm font-bold tracking-wider uppercase">
            <Truck size={17} className="text-brand-blue" aria-hidden="true" />
            <span>{t("towTruck.intercityDispatchTitle")}</span>
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TowTruckAssignmentBadge assignment={order.assignment} driverName={order.driverName} />
          {order.driverId && <bdi className="text-xs text-ink-500">#{order.driverId}</bdi>}
        </div>
      </div>

      {/* Driver Operations (Removal & Account Management) */}
      <div className="pt-2">
        <TowTruckDriverOperations
          order={order}
          stale={stale}
          operations={operations}
          onDirtyChange={onAccountDirtyChange}
        />
      </div>

      {/* Dispatch Workflow (Initial Assignment & Pricing) */}
      <div className="border-ink-200 border-t pt-2">
        <TowTruckDispatch
          order={order}
          onDirtyChange={onAssignmentDirtyChange}
          onBusyChange={onAssignmentBusyChange}
          operationsBlocked={operations.locked}
          removalHistory={operations.removalHistory}
          stale={stale}
        />
      </div>
    </section>
  );
}
