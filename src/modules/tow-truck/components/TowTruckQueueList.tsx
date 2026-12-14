/**
 * @file TowTruckQueueList.tsx
 * @description «طلبات السطحات» list for IntraCity, InterCity and All. One row
 * model (`queueRowModel`) shared with the quick preview and the order workspace:
 * order & time · service & route · stage & amount · driver · next action.
 * Desktop renders a table; small screens render the same content as cards.
 * Read-only: the next-action link only opens the order workspace.
 */
import type { MouseEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Car, Eye } from "lucide-react";
import { SaudiRiyalIcon } from "@shared/components/icons/SaudiRiyalIcon";
import { isArabicLanguage } from "@modules/vehicles/lib/modelLocalization";
import { handleOrderLinkClick, openOrderFromQueue, safeQueueUrl } from "../lib/queueContinuity";
import { formatTowTruckOrderDate } from "../lib/towTruckDate";
import { formatSar } from "../lib/orderJourney";
import { queueRoute, queueRowModel, type QueueRowModel } from "../lib/queuePresentation";
import type { TowTruckOrder } from "../lib/towTruckModel";
import { TowTruckServiceIcon } from "./TowTruckServiceIcon";

export interface TowTruckQueueListProps {
  orders: TowTruckOrder[];
  /** Orders with a local operation still settling in this browser session. */
  heldIds: ReadonlySet<string>;
  fromQueue: string;
  selectedOrderId?: string;
  onSelectOrder?: (id: string) => void;
}

interface CellProps {
  order: TowTruckOrder;
  row: QueueRowModel;
}

function ServiceTile({ order }: { order: TowTruckOrder }) {
  const { t } = useTranslation();
  const service = order.dispatchService;
  return (
    <div className="tow-ql-service" data-service={service}>
      <TowTruckServiceIcon service={service} className="tow-ql-service-icon" />
      <span>{t(`towTruck.wsService_${service}`)}</span>
    </div>
  );
}

function OrderCell({ order }: { order: TowTruckOrder }) {
  const { t, i18n } = useTranslation();
  const date = formatTowTruckOrderDate(order.createdAt, i18n.language);
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-brand-blue truncate text-sm font-bold">
        <bdi>{order.number}</bdi>
        {order.customer && (
          <>
            <span className="text-ink-400 mx-1.5" aria-hidden="true">
              ·
            </span>
            <bdi>{order.customer}</bdi>
          </>
        )}
      </p>
      <p className="text-ink-500 text-xs">
        {date.valid ? (
          <time dateTime={date.iso ?? undefined} title={date.absolute}>
            {date.relative ?? date.absolute}
          </time>
        ) : (
          t("towTruck.wsQNoDate")
        )}
      </p>
    </div>
  );
}

function RouteCell({ order }: { order: TowTruckOrder }) {
  const { t, i18n } = useTranslation();
  const isAr = isArabicLanguage(i18n.language);
  const route = queueRoute(order);
  const vehicle = (isAr ? order.vehicleAr : order.vehicle) ?? order.vehicle;
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-ink-900 text-sm leading-6">
        <bdi>{route.from ?? t("towTruck.wsAddressMissing")}</bdi>{" "}
        <span className="text-ink-500">{t("towTruck.wsQTo")}</span>{" "}
        <bdi>{route.to ?? t("towTruck.wsAddressMissing")}</bdi>
      </p>
      <p className="text-ink-500 flex min-w-0 items-center gap-1.5 text-xs">
        <Car size={13} className="shrink-0" aria-hidden="true" />
        <bdi className="truncate">{vehicle || t("towTruck.vehicleMissing")}</bdi>
        {order.plate && (
          <>
            <span aria-hidden="true">·</span>
            <bdi className="shrink-0">{order.plate}</bdi>
          </>
        )}
      </p>
    </div>
  );
}

function Amount({ value }: { value: number | null }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <bdi>{formatSar(value)}</bdi>
      <SaudiRiyalIcon className="size-3.5" title="SAR" />
    </span>
  );
}

function StatusCell({ order, row }: CellProps) {
  const { t } = useTranslation();
  const hasAmount = order.total !== null && order.total > 0;
  let detail: ReactNode;
  if (row.stage === "prepare") {
    detail =
      row.fixedPrice && hasAmount ? (
        <>
          {t("towTruck.wsQFixedPrice")} <Amount value={order.total} />
        </>
      ) : (
        t(row.fixedPrice ? "towTruck.wsQChooseDriverHint" : "towTruck.wsQSetPriceHint")
      );
  } else if (row.stage === "cancelled" && !hasAmount) {
    detail = t("towTruck.wsQNoAmount");
  } else {
    detail = (
      <>
        {hasAmount ? <Amount value={order.total} /> : t("towTruck.wsQNoAmount")}
        {/* The pill already names the payment problem in these stages. */}
        {!["paymentFailed", "refunded", "paymentUnverified"].includes(row.stage) && (
          <>
            <span aria-hidden="true">·</span>
            <span>{t(`towTruck.wsQPay_${row.payment}`)}</span>
          </>
        )}
      </>
    );
  }
  return (
    <div className="space-y-1.5">
      <span className="tow-ws-stage-pill tow-ql-stage" data-stage={row.stage}>
        {t(`towTruck.wsStage_${row.stage}`)}
      </span>
      <p className="text-ink-700 flex flex-wrap items-center gap-1 text-xs">{detail}</p>
    </div>
  );
}

function DriverCell({ order, row }: CellProps) {
  const { t } = useTranslation();
  if (row.driver === "none" || row.driver === "unknown")
    return (
      <p className="text-ink-400 text-sm">
        {t(row.driver === "none" ? "towTruck.wsQNoDriver" : "towTruck.wsQDriverUnknown")}
      </p>
    );
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-ink-900 truncate text-sm font-medium">
        <bdi>{order.driverName ?? t("towTruck.wsQDriverNameMissing")}</bdi>
      </p>
      <p className="text-ink-500 text-xs">{t(`towTruck.wsQDriver_${row.driver}`)}</p>
    </div>
  );
}

/** «الإجراء التالي»: the row's details entry; only opens the order workspace. */
export function TowTruckQueueActionLink({
  order,
  row,
  fromQueue,
}: CellProps & { fromQueue: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Link
      className="tow-ql-action"
      data-tone={row.tone}
      to={`/admin/tow-truck/${order.id}`}
      state={{ fromQueue: safeQueueUrl(fromQueue) ?? "/admin/tow-truck" }}
      data-order-id={order.id}
      data-queue-control="details"
      onClick={(event) => handleOrderLinkClick(event, navigate, fromQueue, order.id, "details")}
      aria-label={t("towTruck.wsQActionLabel", {
        action: t(`towTruck.wsQAction_${row.action}`),
        number: order.number,
      })}
    >
      {t(`towTruck.wsQAction_${row.action}`)}
    </Link>
  );
}

function PreviewButton({
  order,
  onSelectOrder,
}: {
  order: TowTruckOrder;
  onSelectOrder?: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="tow-ql-preview"
      data-order-id={order.id}
      data-queue-control="preview"
      aria-haspopup="dialog"
      onClick={() => onSelectOrder?.(order.id)}
      aria-label={t("towTruck.qOpenPreview", { number: order.number })}
      title={t("towTruck.quickPreview")}
    >
      <Eye size={18} aria-hidden="true" />
    </button>
  );
}

export function TowTruckQueueList({
  orders,
  heldIds,
  fromQueue,
  selectedOrderId,
  onSelectOrder,
}: TowTruckQueueListProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // The whole row opens the order workspace (owner request). Keyboard and screen-reader
  // users keep the real link («الإجراء التالي»); the eye button and links handle themselves.
  const openRow = (event: MouseEvent<HTMLElement>, orderId: string) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if ((event.target as HTMLElement).closest("a, button, input, [role='button']")) return;
    if (window.getSelection()?.toString()) return; // let operators copy text
    const url = safeQueueUrl(fromQueue) ?? "/admin/tow-truck";
    if (event.metaKey || event.ctrlKey) {
      window.open(`/admin/tow-truck/${orderId}`, "_blank", "noopener");
      return;
    }
    openOrderFromQueue(navigate, { url, orderId, control: "details", scrollY: window.scrollY });
  };
  const rows = orders.map((order) => ({ order, row: queueRowModel(order, heldIds.has(order.id)) }));
  return (
    <>
      <div className="tow-ql-desktop">
        <table className="tow-ql-table">
          <caption className="sr-only">{t("towTruck.queue")}</caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">{t("towTruck.serviceType")}</span>
              </th>
              <th scope="col">{t("towTruck.wsQColOrder")}</th>
              <th scope="col">{t("towTruck.wsQColRoute")}</th>
              <th scope="col">{t("towTruck.wsQColStatus")}</th>
              <th scope="col">{t("towTruck.wsQColDriver")}</th>
              <th scope="col">{t("towTruck.wsQColAction")}</th>
              <th scope="col">
                <span className="sr-only">{t("towTruck.quickPreview")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ order, row }) => (
              <tr
                key={order.id}
                className="tow-ql-row"
                data-order-id={order.id}
                data-selected={selectedOrderId === order.id}
                onClick={(event) => openRow(event, order.id)}
              >
                <td className="tow-ql-service-cell">
                  <ServiceTile order={order} />
                </td>
                <td>
                  <OrderCell order={order} />
                </td>
                <td>
                  <RouteCell order={order} />
                </td>
                <td>
                  <StatusCell order={order} row={row} />
                </td>
                <td>
                  <DriverCell order={order} row={row} />
                </td>
                <td>
                  <TowTruckQueueActionLink order={order} row={row} fromQueue={fromQueue} />
                </td>
                <td className="tow-ql-preview-cell">
                  <PreviewButton order={order} onSelectOrder={onSelectOrder} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="tow-ql-cards" aria-label={t("towTruck.queue")}>
        {rows.map(({ order, row }) => (
          <li
            key={order.id}
            className="tow-ql-card tow-ql-row"
            data-order-id={order.id}
            data-selected={selectedOrderId === order.id}
            onClick={(event) => openRow(event, order.id)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <ServiceTile order={order} />
                <OrderCell order={order} />
              </div>
              <PreviewButton order={order} onSelectOrder={onSelectOrder} />
            </div>
            <RouteCell order={order} />
            <div className="grid grid-cols-2 gap-3">
              <StatusCell order={order} row={row} />
              <DriverCell order={order} row={row} />
            </div>
            <div className="border-divider flex justify-end border-t pt-3">
              <TowTruckQueueActionLink order={order} row={row} fromQueue={fromQueue} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
