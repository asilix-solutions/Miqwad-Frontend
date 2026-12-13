/**
 * @file TowTruckOrderDetails.tsx
 * @description Read-only cards of the order workspace: «تفاصيل النقل» (with the
 * route map) and «العميل والمركبة». Values come straight from the adapted GET;
 * missing values say so instead of being inferred.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Map as MapIcon, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isArabicLanguage } from "@modules/vehicles/lib/modelLocalization";
import type { TowTruckOrder } from "../lib/towTruckModel";
import { formatTowTruckOrderDate } from "../lib/towTruckDate";
import { mappablePoint, straightLineKm } from "../lib/orderJourney";
import { TowTruckPlateDisplay } from "./TowTruckPlateDisplay";
import { TowTruckRouteMapDialog } from "./TowTruckRouteMapDialog";

function DetailField({
  label,
  children,
  wide,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`min-w-0 space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <dt className="text-ink-500 text-xs">{label}</dt>
      <dd className="text-brand-blue text-[15px] font-bold break-words">{children}</dd>
    </div>
  );
}

function Missing() {
  const { t } = useTranslation();
  return <span className="text-ink-400 text-sm font-normal">{t("towTruck.wsNotAvailable")}</span>;
}

const place = (point: TowTruckOrder["origin"]) =>
  [point.title, point.description].filter(Boolean).join(" · ");

export function TowTruckTransportCard({ order }: { order: TowTruckOrder }) {
  const { t, i18n } = useTranslation();
  const [mapOpen, setMapOpen] = useState(false);
  const created = formatTowTruckOrderDate(order.createdAt, i18n.language);
  const origin = mappablePoint(order.origin);
  const destination = mappablePoint(order.destination);
  const distance =
    origin && destination && !order.sameLocations ? straightLineKm(origin, destination) : null;
  const pickup =
    order.isInterCity && order.intercityDetails.originCityName
      ? [order.intercityDetails.originCityName, place(order.origin)].filter(Boolean).join(" · ")
      : place(order.origin);
  const dropoff =
    order.isInterCity && order.intercityDetails.destinationCityName
      ? [order.intercityDetails.destinationCityName, place(order.destination)]
          .filter(Boolean)
          .join(" · ")
      : place(order.destination);

  return (
    <section className="tow-ws-card space-y-5" aria-labelledby="tow-transport-title">
      <h2 id="tow-transport-title" className="text-brand-blue text-lg font-bold">
        {t("towTruck.wsTransportTitle")}
      </h2>
      <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        <DetailField label={t("towTruck.wsPickup")}>{pickup || <Missing />}</DetailField>
        <DetailField label={t("towTruck.wsDropoff")}>{dropoff || <Missing />}</DetailField>
        <DetailField label={t("towTruck.wsOrderDate")}>
          {created.valid ? (
            <time dateTime={created.iso ?? undefined}>{created.absolute}</time>
          ) : (
            <Missing />
          )}
        </DetailField>
        <DetailField label={t("towTruck.serviceType")}>
          {t(`towTruck.wsService_${order.serviceType}`)}
        </DetailField>
        {order.notes && (
          <DetailField label={t("towTruck.notes")} wide>
            <span className="text-ink-700 text-sm font-medium whitespace-pre-line">
              {order.notes}
            </span>
          </DetailField>
        )}
      </dl>
      {(order.sameLocations || order.stage === "checkDetails") && (
        <p className="tow-ws-notice" data-phase="blocked" role="status">
          {t("towTruck.p4rTripEvidenceWarning")}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-500 text-xs">
          {order.isInterCity && order.routeSummary
            ? t("towTruck.wsRouteLine", { route: order.routeSummary })
            : distance !== null
              ? t("towTruck.wsDistanceLine", { km: distance.toFixed(1) })
              : null}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => setMapOpen(true)}
        >
          <MapIcon size={15} aria-hidden="true" />
          {t("towTruck.wsShowOnMap")}
        </Button>
      </div>
      <TowTruckRouteMapDialog order={order} open={mapOpen} onOpenChange={setMapOpen} />
    </section>
  );
}

export function TowTruckCustomerCard({ order }: { order: TowTruckOrder }) {
  const { t, i18n } = useTranslation();
  const vehicle = isArabicLanguage(i18n.language)
    ? (order.vehicleAr ?? order.vehicle)
    : order.vehicle;
  const receiver = order.intercityDetails;
  return (
    <section className="tow-ws-card space-y-5" aria-labelledby="tow-customer-title">
      <h2 id="tow-customer-title" className="text-brand-blue text-lg font-bold">
        {t("towTruck.wsCustomerTitle")}
      </h2>
      <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        <DetailField label={t("towTruck.wsCustomer")}>{order.customer ?? <Missing />}</DetailField>
        <DetailField label={t("towTruck.wsVehicle")}>{vehicle ?? <Missing />}</DetailField>
        <DetailField label={t("towTruck.wsPhone")}>
          {order.phone ? (
            <a href={`tel:${order.phone}`} className="hover:underline" dir="ltr">
              {order.phone}
            </a>
          ) : (
            <Missing />
          )}
        </DetailField>
        <DetailField label={t("towTruck.wsPlate")}>
          {order.plate ? (
            <TowTruckPlateDisplay plate={order.plate} className="text-sm" />
          ) : (
            <Missing />
          )}
        </DetailField>
        {order.isInterCity && (
          <>
            <DetailField label={t("towTruck.wsReceiver")}>
              {receiver.receiverName ?? <Missing />}
            </DetailField>
            <DetailField label={t("towTruck.wsReceiverPhone")}>
              {receiver.receiverPhone ? (
                <a href={`tel:${receiver.receiverPhone}`} className="hover:underline" dir="ltr">
                  {receiver.receiverPhone}
                </a>
              ) : (
                <Missing />
              )}
            </DetailField>
          </>
        )}
      </dl>
      {order.attachments.some((file) => file.url) && (
        <div className="border-ink-100 space-y-2 border-t pt-4">
          <h3 className="text-ink-500 text-xs">{t("towTruck.wsAttachments")}</h3>
          <ul className="flex flex-wrap gap-2">
            {order.attachments
              .filter((file) => file.url)
              .map((file, index) => (
                <li key={file.key}>
                  <a
                    href={file.url ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border-ink-200 text-ink-900 hover:bg-ink-50 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                  >
                    <Paperclip size={13} aria-hidden="true" />
                    {file.name ?? t("towTruck.wsAttachmentN", { n: index + 1 })}
                  </a>
                </li>
              ))}
          </ul>
        </div>
      )}
    </section>
  );
}
