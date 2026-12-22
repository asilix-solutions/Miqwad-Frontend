/**
 * Payment facts under the price in the follow-up card, shown only when the
 * backend sends them (neither field is in the Swagger GET DTOs yet):
 * - awaiting payment → the payment deadline and the time left; once it passes,
 *   that the backend cancels the order automatically.
 * - cancelled → the cancellation fee kept and the amount refunded.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Clock3 } from "lucide-react";
import { SaudiRiyalIcon } from "@shared/components/icons/SaudiRiyalIcon";
import type { TowTruckOrder } from "../lib/towTruckModel";
import { formatSar, type JourneyStage } from "../lib/orderJourney";
import { paymentDeadline } from "../lib/towTruckDate";

const AWAITING: JourneyStage[] = ["awaitingPayment", "paymentFailed"];

function useMinuteClock(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 30_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [active]);
  return now;
}

function SarValue({ value }: { value: number | null }) {
  return (
    <span className="text-ink-900 flex items-center gap-1 font-bold">
      <bdi dir="ltr">{formatSar(value)}</bdi>
      <SaudiRiyalIcon className="text-ink-500 size-3.5" title="SAR" />
    </span>
  );
}

export function TowTruckPaymentFacts({
  order,
  stage,
}: {
  order: TowTruckOrder;
  stage: JourneyStage;
}) {
  const { t, i18n } = useTranslation();
  const awaiting = AWAITING.includes(stage) && !!order.paymentExpiresAt;
  const now = useMinuteClock(awaiting);
  const deadline = awaiting ? paymentDeadline(order.paymentExpiresAt, now) : null;

  if (deadline) {
    const time = new Intl.DateTimeFormat(i18n.language, {
      hour: "2-digit",
      minute: "2-digit",
      numberingSystem: "latn",
    }).format(deadline.expiresAt);
    // Western digits, like the amounts (RelativeTimeFormat takes them via the locale tag).
    const left = new Intl.RelativeTimeFormat(`${i18n.language}-u-nu-latn`, {
      numeric: "auto",
    }).format(deadline.minutesLeft, "minute");
    return (
      <p
        className={`flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-xs leading-relaxed ${deadline.expired ? "bg-warning-50 text-ink-900" : "bg-ink-50 text-ink-700"}`}
        role="status"
      >
        <Clock3
          size={14}
          className={`mt-0.5 shrink-0 ${deadline.expired ? "text-warning-500" : "text-ink-500"}`}
          aria-hidden="true"
        />
        <span>
          {deadline.expired
            ? t("towTruck.paymentDeadlinePassed", { time })
            : t("towTruck.paymentDeadline", { time, left })}
        </span>
      </p>
    );
  }

  // Unpaid orders never carry a fee; a 0 there means nothing.
  const wasPaid = order.paymentCode === 2 || order.paymentCode === 4;
  if (stage === "cancelled" && wasPaid && order.cancellationFee !== null) {
    const refund = order.total !== null ? Math.max(0, order.total - order.cancellationFee) : null;
    return (
      <dl className="bg-ink-50 space-y-2 rounded-[10px] px-3 py-2.5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-500">{t("towTruck.cancelFeeKept")}</dt>
          <dd>
            <SarValue value={order.cancellationFee} />
          </dd>
        </div>
        {refund !== null && (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-500">
              {t(
                order.paymentCode === 4 ? "towTruck.cancelRefunded" : "towTruck.cancelRefundAmount",
              )}
            </dt>
            <dd>
              <SarValue value={refund} />
            </dd>
          </div>
        )}
      </dl>
    );
  }

  return null;
}
