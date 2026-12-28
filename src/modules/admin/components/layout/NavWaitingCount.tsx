import { useTranslation } from "react-i18next";
import { useSuppliersSummaryQuery } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { formatFinanceCount } from "@modules/dealer-finance/lib/financeFormat";
import { cn } from "@shared/lib/utils";
import type { AdminNavItem } from "../../config/adminNavigation";
import { useWaitingOrdersCount } from "../../hooks/useWaitingOrdersCount";

const MAX_SHOWN = 99;

interface Props {
  item: AdminNavItem;
  className?: string;
}

/**
 * Open work waiting in a section, from the same cached requests as the
 * dashboard's follow-up list. Sections without such a figure show nothing.
 */
export function NavWaitingCount({ item, className }: Props) {
  if (item.key === "orders") return <OrdersCount className={className} />;
  if (item.key === "transactions") return <SuppliersCount className={className} />;
  return null;
}

function OrdersCount({ className }: { className?: string }) {
  const { data } = useWaitingOrdersCount("SpareParts");
  return <CountBadge name="partsOrders" count={data} className={className} />;
}

function SuppliersCount({ className }: { className?: string }) {
  const { data } = useSuppliersSummaryQuery();
  return <CountBadge name="unpaidSales" count={data?.unpaidSales} className={className} />;
}

interface CountBadgeProps {
  name: "partsOrders" | "unpaidSales";
  count: number | undefined;
  className?: string;
}

/** Hidden while loading, on failure and at zero: the dashboard reports those states. */
function CountBadge({ name, count, className }: CountBadgeProps) {
  const { t, i18n } = useTranslation();
  if (!count) return null;
  const formatted = formatFinanceCount(count, i18n.language);
  const label = `${t(`superAdmin.dashboard.followUp.${name}`)}: ${formatted}`;
  return (
    <span
      title={label}
      className={cn(
        "min-w-6 shrink-0 rounded-full bg-[var(--color-warning-50)] px-1.5 py-0.5 text-center text-xs leading-4 font-bold text-[var(--color-ink-body)] tabular-nums",
        className,
      )}
    >
      <bdi aria-hidden>
        {count > MAX_SHOWN ? `${formatFinanceCount(MAX_SHOWN, i18n.language)}+` : formatted}
      </bdi>
      <span className="sr-only">{label}</span>
    </span>
  );
}
