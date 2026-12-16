/**
 * Small presentational pieces shared by the stock and dealer views: the stock
 * status badge, the listing/account badge and the quantity figure.
 */
import { useTranslation } from "react-i18next";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { cn } from "@shared/lib/utils";
import { formatFinanceCount } from "@modules/dealer-finance/lib/financeFormat";
import type { StockStatusKey } from "../types";
import { STATUS_DOT } from "../lib/stockStatusStyle";

const STATUS_TONE: Record<StockStatusKey, BadgeTone> = {
  inStock: "success",
  lowStock: "warning",
  outOfStock: "danger",
};

const QUANTITY_TEXT: Record<StockStatusKey, string> = {
  inStock: "text-[var(--color-ink-body)]",
  lowStock: "text-[var(--color-warning-500)]",
  outOfStock: "text-[var(--color-danger-500)]",
};

export function StockStatusBadge({ status }: { status: StockStatusKey }) {
  const { t } = useTranslation();
  return (
    <Badge tone={STATUS_TONE[status]}>
      <span aria-hidden className={cn("size-1.5 rounded-full", STATUS_DOT[status])} />
      {t(`warehouse.status.${status}`)}
    </Badge>
  );
}

export function ActiveBadge({ isActive }: { isActive: boolean }) {
  const { t } = useTranslation();
  return (
    <Badge tone={isActive ? "success" : "neutral"}>
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          isActive ? "bg-[var(--color-success-500)]" : "bg-[var(--color-muted)]",
        )}
      />
      {t(isActive ? "warehouse.active.active" : "warehouse.active.inactive")}
    </Badge>
  );
}

/** Quantity coloured by status, so a short stock reads at a glance (the badge carries the word). */
export function StockQuantity({
  value,
  status,
  className,
}: {
  value: number;
  status: StockStatusKey;
  className?: string;
}) {
  const { i18n } = useTranslation();
  return (
    <bdi className={cn("font-bold tabular-nums", QUANTITY_TEXT[status], className)}>
      {formatFinanceCount(value, i18n.language)}
    </bdi>
  );
}

/** A count that only draws attention when it is above zero (dealer low / out columns). */
export function AttentionCount({ value, tone }: { value: number; tone: "warning" | "danger" }) {
  const { i18n } = useTranslation();
  if (value <= 0) {
    return <bdi className="text-[var(--color-muted)] tabular-nums">0</bdi>;
  }
  return (
    <Badge tone={tone} className="tabular-nums">
      {formatFinanceCount(value, i18n.language)}
    </Badge>
  );
}
