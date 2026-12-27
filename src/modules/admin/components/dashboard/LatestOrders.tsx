import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { OrderStatusBadge } from "@modules/orders/components/OrderStatusBadge";
import { OrderTypeBadge } from "@modules/orders/components/OrderTypeBadge";
import { useOrdersList } from "@modules/orders/hooks/useOrdersQueries";
import type { Order } from "@modules/orders/types";
import { formatDate } from "@shared/lib/formatDate";
import { DashboardWidget, WidgetEmpty, WidgetError, WidgetSkeleton } from "./DashboardWidget";

const ROWS = 6;

/** Same destinations as the Orders page: tow orders have their own workspace. */
function orderPath(order: Order): string {
  return order.type === "TowTruck"
    ? `/admin/tow-truck/${order.id}`
    : `/admin/orders?order=${order.id}`;
}

export function LatestOrders() {
  const { t, i18n } = useTranslation();
  const { data, isPending, isError, refetch } = useOrdersList({
    pageNumber: 1,
    pageSize: ROWS,
    sortBy: "createdAt",
    sortDescending: true,
  });

  return (
    <DashboardWidget title={t("superAdmin.dashboard.widgets.latestOrders")} to="/admin/orders">
      {isPending ? (
        <WidgetSkeleton rows={ROWS} />
      ) : isError && !data ? (
        <WidgetError onRetry={() => void refetch()} />
      ) : !data?.items.length ? (
        <WidgetEmpty />
      ) : (
        <ul className="-mx-2 flex flex-col">
          {data.items.slice(0, ROWS).map((order) => (
            <li key={order.id} className="border-b border-[var(--color-divider)] last:border-0">
              <Link
                to={orderPath(order)}
                className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-sm)] px-2 py-2 transition-colors outline-none hover:bg-[var(--color-surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40"
              >
                <span className="min-w-[8rem] flex-1 truncate text-sm text-[var(--color-ink-body)]">
                  {order.userFullName || "—"}
                </span>
                <OrderTypeBadge type={order.type} />
                <OrderStatusBadge status={order.status} />
                <span className="shrink-0 text-xs text-[var(--color-muted)]">
                  {formatDate(order.createdAt, i18n.language)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidget>
  );
}
