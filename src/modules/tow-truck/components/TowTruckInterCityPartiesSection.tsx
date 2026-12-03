/**
 * InterCity logistics contacts. Addresses are recorded once in the preceding
 * route section; this section keeps the distinct sender/receiver identities.
 */
import { useTranslation } from "react-i18next";
import { Phone, User, UserCheck } from "lucide-react";
import type { TowTruckOrder } from "../lib/towTruckModel";

interface Props {
  order: TowTruckOrder;
}

function ContactPhone({ value }: { value: string | null | undefined }) {
  const { t } = useTranslation();
  const clean = value?.replace(/[\s()-]/g, "");
  const canCall = Boolean(clean && /^\+?\d{5,15}$/.test(clean));
  if (!value) return <span className="text-xs text-ink-500">{t("towTruck.contactMissing")}</span>;
  if (!canCall) return <bdi dir="ltr" className="text-xs text-ink-800">{value}</bdi>;
  return (
    <a
      href={`tel:${clean}`}
      className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 px-2.5 py-1 text-xs font-semibold text-brand-blue hover:bg-brand-50"
      title={t("towTruck.call")}
    >
      <Phone size={13} aria-hidden="true" />
      <bdi dir="ltr">{value}</bdi>
    </a>
  );
}

export function TowTruckInterCityPartiesSection({ order }: Props) {
  const { t } = useTranslation();
  const receiver = order.intercityDetails;
  const hasReceiver = Boolean(receiver.receiverName || receiver.receiverPhone);

  return (
    <section className="rounded-2xl border border-ink-200 bg-white p-4 lg:p-5 shadow-xs space-y-3">
      <h3 className="text-sm font-bold text-ink-900 flex items-center gap-2">
        <UserCheck size={17} className="text-brand-blue" aria-hidden="true" />
        {t("towTruck.logisticsPartiesTitle")}
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-ink-200 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-brand-blue">
            <User size={14} aria-hidden="true" />
            {t("towTruck.senderParty")}
          </div>
          <div className="flex flex-wrap items-baseline gap-2">
            <strong className="text-sm text-ink-900">{order.customer ?? t("towTruck.customerMissing")}</strong>
            {order.customerId && <small className="text-ink-500">{t("towTruck.partyIdentity")}: <bdi>#{order.customerId}</bdi></small>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-2">
            <span className="text-xs text-ink-500">{t("towTruck.senderContact")}</span>
            <ContactPhone value={order.phone} />
          </div>
        </div>
        <div className="rounded-xl border border-ink-200 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-brand-orange">
            <UserCheck size={14} aria-hidden="true" />
            {t("towTruck.receiverParty")}
          </div>
          {hasReceiver ? (
            <>
              <strong className="text-sm text-ink-900">{receiver.receiverName ?? t("towTruck.receiverUnavailable")}</strong>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-2">
                <span className="text-xs text-ink-500">{t("towTruck.receiverContact")}</span>
                <ContactPhone value={receiver.receiverPhone} />
              </div>
            </>
          ) : (
            <span className="text-xs text-ink-500">{t("towTruck.receiverUnavailable")}</span>
          )}
        </div>
      </div>
    </section>
  );
}
