/**
 * Small presentational pieces shared by the Suppliers table, mobile cards and
 * details drawer: status badge, balance due and the aging bar.
 */
import { useTranslation } from "react-i18next";
import { AlertTriangle, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@shared/lib/utils";
import type { SupplierAging } from "../types";
import { AGING_BUCKETS, agingShares, type AgingBucket } from "../lib/supplierList";
import { formatFinanceMoneyText, formatFinancePercent } from "../lib/financeFormat";
import { FinanceMoney } from "./FinanceMoney";

export function SupplierStatusBadge({ isActive }: { isActive: boolean }) {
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
      {t(
        isActive
          ? "dealerFinance.suppliers.status.active"
          : "dealerFinance.suppliers.status.inactive",
      )}
    </Badge>
  );
}

/**
 * Balance due: warning red when Miqwad owes the dealer, neutral at zero, and a
 * distinct blue style (minus kept) when the dealer owes Miqwad after a reversal.
 */
export function SupplierBalance({
  value,
  currency,
  className,
}: {
  value: number;
  currency: string;
  className?: string;
}) {
  const { t } = useTranslation();
  if (value < 0) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            className={cn(
              "inline-flex flex-col items-start gap-0.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40",
              className,
            )}
          >
            <FinanceMoney
              value={value}
              currency={currency}
              className="font-bold text-[var(--color-brand-blue)] underline decoration-dotted underline-offset-4"
            />
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-blue)]">
              <Info aria-hidden className="size-3" />
              {t("dealerFinance.suppliers.balance.owedShort")}
              <span className="sr-only">: {t("dealerFinance.suppliers.balance.owedToMiqwad")}</span>
            </span>
          </span>
        </TooltipTrigger>
        <TooltipContent>{t("dealerFinance.suppliers.balance.owedToMiqwad")}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <FinanceMoney
      value={value}
      currency={currency}
      className={cn(
        value > 0
          ? "font-bold text-[var(--color-danger-600)]"
          : "font-medium text-[var(--color-muted)]",
        className,
      )}
    />
  );
}

/** Increasingly toward red: 0–30 light amber … 90+ deep red. */
const BUCKET_COLOR: Record<AgingBucket, string> = {
  unpaid0To30Days: "bg-[color-mix(in_srgb,var(--color-warning-500)_45%,white)]",
  unpaid31To60Days: "bg-[var(--color-warning-500)]",
  unpaid61To90Days: "bg-[var(--color-danger-500)]",
  unpaidOver90Days: "bg-[var(--color-danger-700)]",
};

const BUCKET_SHORT: Record<AgingBucket, string> = {
  unpaid0To30Days: "short0To30",
  unpaid31To60Days: "short31To60",
  unpaid61To90Days: "short61To90",
  unpaidOver90Days: "shortOver90",
};

function useAgingText(aging: SupplierAging, currency: string): string {
  const { t, i18n } = useTranslation();
  return AGING_BUCKETS.map(
    (key) =>
      `${t(`dealerFinance.suppliers.aging.${key}`)}: ${formatFinanceMoneyText(aging[key], i18n.language, currency)}`,
  ).join(i18n.language.startsWith("ar") ? "، " : ", ");
}

/**
 * Compact stacked bar of unpaid amounts by age. Colours are never the only
 * signal: the exact amounts are in the tooltip and in screen-reader text, and
 * `chips` adds the four labelled amounts under the bar.
 */
export function SupplierAgingBar({
  aging,
  currency,
  chips = false,
  className,
}: {
  aging: SupplierAging;
  currency: string;
  /** Four labelled amounts under the bar (desktop table only). */
  chips?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const shares = agingShares(aging);
  const description = useAgingText(aging, currency);
  const empty = shares.total === 0;

  return (
    <div className={cn("min-w-28 space-y-1.5", className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            role="img"
            tabIndex={0}
            aria-label={`${t("dealerFinance.suppliers.aging.label")}: ${
              empty ? t("dealerFinance.suppliers.aging.none") : description
            }`}
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-2)] ring-offset-1 outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-blue)]/40"
          >
            {AGING_BUCKETS.map((key) =>
              shares[key] > 0 ? (
                <span
                  key={key}
                  className={cn("h-full", BUCKET_COLOR[key])}
                  style={{ width: `${shares[key] * 100}%` }}
                />
              ) : null,
            )}
          </div>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          {empty ? (
            t("dealerFinance.suppliers.aging.none")
          ) : (
            <dl className="space-y-1">
              {AGING_BUCKETS.map((key) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <dt className="inline-flex items-center gap-1.5">
                    <span aria-hidden className={cn("size-2 rounded-full", BUCKET_COLOR[key])} />
                    {t(`dealerFinance.suppliers.aging.${key}`)}
                  </dt>
                  <dd>
                    <FinanceMoney value={aging[key]} currency={currency} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </TooltipContent>
      </Tooltip>
      {chips && (
        <ul aria-hidden className="flex flex-wrap gap-1">
          {AGING_BUCKETS.map((key) => (
            <li
              key={key}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] leading-none tabular-nums",
                aging[key] > 0
                  ? key === "unpaidOver90Days"
                    ? "border-[var(--color-danger-200)] bg-[var(--color-danger-50)] font-semibold text-[var(--color-danger-700)]"
                    : "border-[var(--color-divider)] text-[var(--color-ink-secondary)]"
                  : "border-transparent text-[var(--color-muted)]",
              )}
            >
              <span className={cn("size-1.5 rounded-full", BUCKET_COLOR[key])} />
              <bdi dir="ltr">{t(`dealerFinance.suppliers.aging.${BUCKET_SHORT[key]}`)}</bdi>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Text flag for rows with amounts unpaid for more than 90 days. */
export function SupplierOverdueFlag() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-danger-50)] px-2 py-0.5 text-xs font-medium text-[var(--color-danger-700)]">
      <AlertTriangle aria-hidden className="size-3" />
      {t("dealerFinance.suppliers.aging.over90Flag")}
    </span>
  );
}

/**
 * The supplier's ACTIVE Miqwad percentage from `/api/suppliers`. `null` = no
 * active rate → a warning "Not set" badge whose tooltip says 0% is applied at
 * checkout. `undefined` (field not sent by the server) shows a dash.
 */
export function SupplierCommercialRate({ rate }: { rate: number | null | undefined }) {
  const { t, i18n } = useTranslation();
  if (rate === undefined) return <span className="text-[var(--color-muted)]">—</span>;
  if (rate === null) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            tabIndex={0}
            className="bg-warning-50 text-warning-500 focus-visible:ring-warning-500/40 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap outline-none focus-visible:ring-2"
          >
            <AlertTriangle aria-hidden className="size-3" />
            {t("dealerFinance.suppliers.rate.notSet")}
            <span className="sr-only">: {t("dealerFinance.suppliers.rate.notSetTooltip")}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>{t("dealerFinance.suppliers.rate.notSetTooltip")}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <bdi className="font-semibold whitespace-nowrap text-[var(--color-ink-body)] tabular-nums">
      {formatFinancePercent(rate, i18n.language)}
    </bdi>
  );
}
