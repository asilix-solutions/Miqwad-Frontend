import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { HandCoins, PackageMinus, PackageX, RotateCw, ShoppingCart, Truck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Can } from "@shared/auth/Can";
import { cn } from "@shared/lib/utils";
import { useSuppliersSummaryQuery } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { formatFinanceCount } from "@modules/dealer-finance/lib/financeFormat";
import { DEFAULT_LOW_STOCK_THRESHOLD } from "@modules/warehouse/api/warehouseApi";
import { useWarehouseSummaryQuery } from "@modules/warehouse/hooks/useWarehouseQueries";
import { useWaitingOrdersCount } from "../../hooks/useWaitingOrdersCount";
import { DashboardWidget } from "./DashboardWidget";

/** Open work across the live sections; each row opens the list behind its count. */
export function FollowUpList({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <DashboardWidget title={t("superAdmin.dashboard.followUp.title")} className={className}>
      <ul className="-mx-2 flex flex-col">
        <Can permission="orders.view">
          <WaitingOrdersRows />
        </Can>
        <SupplierRow />
        <StockRows />
      </ul>
    </DashboardWidget>
  );
}

function WaitingOrdersRows() {
  const parts = useWaitingOrdersCount("SpareParts");
  const tow = useWaitingOrdersCount("TowTruck");
  return (
    <>
      <FollowUpRow
        name="partsOrders"
        icon={ShoppingCart}
        to="/admin/orders?type=SpareParts"
        query={parts}
        count={parts.data}
      />
      <FollowUpRow
        name="towOrders"
        icon={Truck}
        to="/admin/tow-truck?status=InWaiting"
        query={tow}
        count={tow.data}
      />
    </>
  );
}

function SupplierRow() {
  const query = useSuppliersSummaryQuery();
  return (
    <FollowUpRow
      name="unpaidSales"
      icon={HandCoins}
      to="/admin/transactions"
      query={query}
      count={query.data?.unpaidSales}
    />
  );
}

function StockRows() {
  const query = useWarehouseSummaryQuery({ lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD });
  return (
    <>
      <FollowUpRow
        name="outOfStock"
        icon={PackageX}
        to="/admin/inventory?stock=out"
        query={query}
        count={query.data?.outOfStockItems}
      />
      <FollowUpRow
        name="lowStock"
        icon={PackageMinus}
        to="/admin/inventory?stock=low"
        query={query}
        count={query.data?.lowStockItems}
      />
    </>
  );
}

interface FollowUpRowProps {
  name: "partsOrders" | "towOrders" | "unpaidSales" | "outOfStock" | "lowStock";
  icon: LucideIcon;
  to: string;
  query: { isPending: boolean; refetch: () => unknown };
  count: number | undefined;
}

function FollowUpRow({ name, icon: Icon, to, query, count }: FollowUpRowProps) {
  const { t, i18n } = useTranslation();
  const label = t(`superAdmin.dashboard.followUp.${name}`);
  return (
    <li className="flex items-center gap-1 border-b border-[var(--color-divider)] last:border-0">
      <Link
        to={to}
        className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2 transition-colors outline-none hover:bg-[var(--color-surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40"
      >
        <Icon aria-hidden className="size-5 shrink-0 text-[var(--color-muted)]" />
        <span className="min-w-0 flex-1 text-sm text-[var(--color-ink-body)]">{label}</span>
        {query.isPending ? (
          <span
            aria-hidden
            className="h-6 w-9 animate-pulse rounded-full bg-[var(--color-surface-2)]"
          />
        ) : count === undefined ? (
          <span className="text-xs text-[var(--color-danger-500)]">
            {t("superAdmin.dashboard.followUp.unavailable")}
          </span>
        ) : (
          <bdi
            className={cn(
              "min-w-9 rounded-full px-2.5 py-0.5 text-center text-sm font-bold tabular-nums",
              count > 0
                ? "bg-[var(--color-warning-50)] text-[var(--color-ink-body)]"
                : "text-[var(--color-muted)]",
            )}
          >
            {formatFinanceCount(count, i18n.language)}
          </bdi>
        )}
      </Link>
      {!query.isPending && count === undefined && (
        <button
          type="button"
          onClick={() => void query.refetch()}
          aria-label={t("superAdmin.dashboard.followUp.retry", { name: label })}
          className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-muted)] hover:bg-[var(--color-surface-2)]"
        >
          <RotateCw aria-hidden className="size-4" />
        </button>
      )}
    </li>
  );
}
