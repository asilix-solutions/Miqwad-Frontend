/**
 * Read-only order financial record. Values stay authoritative from the API;
 * never derive or substitute a cost, discount, payment status or duration.
 * The InterCity reference road tariff is displayed in the corridor section only.
 */
import { useTranslation } from "react-i18next";
import { CreditCard, DollarSign, Clock } from "lucide-react";
import type { TowTruckOrder } from "../lib/towTruckModel";
import { TowTruckPaymentStatusBadge } from "./TowTruckStatusBadge";
import { paymentMethodToI18nKey } from "@modules/orders/lib/orderEnums";

interface Props {
  order: TowTruckOrder;
}

export function TowTruckInterCityFinanceSection({ order }: Props) {
  const { t, i18n } = useTranslation();
  const formatAmount = (value: number | null | undefined) =>
    value === null || value === undefined
      ? t("towTruck.missing")
      : `${new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(value)} ${t("towTruck.currencySar")}`;

  return (
    <section className="rounded-2xl border border-ink-200 bg-white p-4 lg:p-5 shadow-xs space-y-3">
      <h3 className="text-sm font-bold text-ink-900 flex items-center gap-2">
        <DollarSign size={17} className="text-success-600" aria-hidden="true" />
        {t("towTruck.intercityFinanceTitle")}
      </h3>
      {/* A single compact row: preserve subtotal, even a zero discount, and total. */}
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-2 rounded-xl border border-ink-200 p-3">
        <div className="min-w-0 flex flex-wrap items-baseline justify-between sm:block gap-2">
          <dt className="text-[11px] text-ink-500">{t("towTruck.recordedSubtotal")}</dt>
          <dd className="text-sm font-semibold text-ink-900">{formatAmount(order.subtotal)}</dd>
        </div>
        <div className="min-w-0 flex flex-wrap items-baseline justify-between sm:block gap-2">
          <dt className="text-[11px] text-ink-500">{t("towTruck.recordedDiscount")}</dt>
          <dd className="text-sm font-semibold text-ink-900">{formatAmount(order.discount)}</dd>
        </div>
        <div className="min-w-0 flex flex-wrap items-baseline justify-between sm:block gap-2">
          <dt className="text-[11px] font-medium text-brand-blue">{t("towTruck.recordedTotal")}</dt>
          <dd className="text-sm font-bold text-brand-blue">{formatAmount(order.total)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-ink-100 pt-3">
        <div className="flex items-center gap-2 flex-wrap">
          <CreditCard size={15} className="text-ink-500" aria-hidden="true" />
          <span className="text-xs text-ink-500">{t("towTruck.payment")}</span>
          <TowTruckPaymentStatusBadge paymentStatus={order.paymentStatus} />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-ink-500">{t("towTruck.paymentMethod")}</span>
          <span className="text-xs font-semibold text-ink-800">
            {order.paymentMethod
              ? t(paymentMethodToI18nKey(order.paymentMethod))
              : t("towTruck.methodUnknown")}
          </span>
        </div>
        {order.duration && (
          <div className="flex items-center gap-2 flex-wrap">
            <Clock size={13} className="text-ink-500" aria-hidden="true" />
            <span className="text-xs text-ink-500">{t("towTruck.duration")}</span>
            <bdi className="text-xs font-semibold text-ink-800">{/^\d+(?:[.,]\d+)?$/.test(order.duration.trim()) ? `${order.duration} (${t("towTruck.durationUnitUnknown")})` : order.duration}</bdi>
          </div>
        )}
      </div>
    </section>
  );
}
