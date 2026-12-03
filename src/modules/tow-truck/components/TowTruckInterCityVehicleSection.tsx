/**
 * InterCity transported vehicle record. Keep each distinct field once:
 * avoid reprinting make/model/year when they already appear in the vehicle name.
 */
import { useTranslation } from "react-i18next";
import { Car } from "lucide-react";
import type { TowTruckOrder } from "../lib/towTruckModel";
import { TowTruckPlateDisplay } from "./TowTruckPlateDisplay";
import { isArabicLanguage } from "@modules/vehicles/lib/modelLocalization";

interface Props {
  order: TowTruckOrder;
}

export function TowTruckInterCityVehicleSection({ order }: Props) {
  const { t, i18n } = useTranslation();
  const isAr = isArabicLanguage(i18n.language);
  const vehicleName = (isAr ? order.vehicleAr : order.vehicle) ?? order.vehicle ?? t("towTruck.vehicleMissing");
  const modelName = isAr ? (order.brandModelAr ?? order.brandModel) : order.brandModel;
  const alreadyInName = (value: string | number | null | undefined) =>
    value !== null && value !== undefined &&
    vehicleName.toLocaleLowerCase().includes(String(value).toLocaleLowerCase());

  const extraSpecs = [
    { key: "make", label: t("towTruck.vehicleMake"), value: order.brandName },
    { key: "model", label: t("towTruck.vehicleModel"), value: modelName },
    { key: "year", label: t("towTruck.vehicleYear"), value: order.brandYear },
  ].filter(({ value }) => value !== null && value !== undefined && !alreadyInName(value));

  return (
    <section className="rounded-2xl border border-ink-200 bg-white p-4 lg:p-5 shadow-xs space-y-3">
      <h3 className="text-sm font-bold text-ink-900 flex items-center gap-2">
        <Car size={17} className="text-brand-blue" aria-hidden="true" />
        {t("towTruck.cargoVehicleTitle")}
      </h3>
      <div className="rounded-xl border border-ink-200 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <strong className="block text-sm text-ink-900 break-words">{vehicleName}</strong>
            {order.vehicleId && <span className="block text-[11px] text-ink-500">{t("towTruck.identity")}: <bdi>#{order.vehicleId}</bdi></span>}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-ink-500">{t("towTruck.vehiclePlate")}</span>
            <TowTruckPlateDisplay plate={order.plate} />
          </div>
        </div>
        {(extraSpecs.length > 0 || order.serialNumber) && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-ink-100 pt-3">
            {extraSpecs.map(({ key, label, value }) => (
              <div key={key} className="min-w-0 space-y-0.5">
                <dt className="text-[11px] text-ink-500">{label}</dt>
                <dd className="text-xs font-semibold text-ink-900 break-words">{value}</dd>
              </div>
            ))}
            {order.serialNumber && (
              <div className="min-w-0 space-y-0.5">
                <dt className="text-[11px] text-ink-500">{t("towTruck.vehicleVin")}</dt>
                <dd className="text-xs font-semibold text-ink-900 break-all"><bdi dir="ltr">{order.serialNumber}</bdi></dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </section>
  );
}
