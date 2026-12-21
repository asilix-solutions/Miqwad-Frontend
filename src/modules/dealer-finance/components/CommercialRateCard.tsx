/**
 * Admin card for one dealer's Miqwad commission
 * (`GET /CommercialRates/dealer/{id}`), shown in the supplier drawer and on
 * the dealer's finance page. States: loading (skeleton), not set (GET 200
 * with `data: null` — expected, not an error), active, inactive (products
 * hidden from the store), error (retry; a 404 = not a dealer). An error stays
 * inside this card so the rest of the page still loads. The editor opens
 * from here.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Pencil, Percent, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProviderCard, ProviderSkeleton } from "@shared/provider-ui";
import { cn } from "@shared/lib/utils";
import { useDealerCommercialRateRecordQuery } from "../hooks/useCommercialRateQueries";
import { formatFinanceDate, formatFinancePercent } from "../lib/financeFormat";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { CommercialRateEditor } from "./CommercialRateEditor";

interface CommercialRateCardProps {
  dealerId: number;
  dealerName: string;
  className?: string;
}

export function CommercialRateCard({ dealerId, dealerName, className }: CommercialRateCardProps) {
  const { t, i18n } = useTranslation();
  const query = useDealerCommercialRateRecordQuery(dealerId);
  const [editing, setEditing] = useState(false);
  const record = query.data;

  if (query.isError) {
    return <FinanceErrorPanel error={query.error} onRetry={() => void query.refetch()} />;
  }

  return (
    <ProviderCard
      className={cn("w-full space-y-4", className)}
      aria-busy={query.isFetching}
      aria-labelledby={`commercial-rate-${dealerId}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-brand-50)] text-[var(--color-brand-orange)]"
          >
            <Percent className="size-5" />
          </span>
          <div className="min-w-0">
            <h3
              id={`commercial-rate-${dealerId}`}
              className="text-base font-bold text-[var(--color-ink-body)]"
            >
              {t("dealerFinance.commercialRate.title")}
            </h3>
            <p className="text-xs text-[var(--color-muted)]">
              {t("dealerFinance.commercialRate.subtitle")}
            </p>
          </div>
        </div>
        {record === null && (
          <Badge tone="warning" size="md">
            {t("dealerFinance.commercialRate.notSetBadge")}
          </Badge>
        )}
        {record && (
          <Badge tone={record.isActive ? "success" : "neutral"} size="md">
            {t(
              record.isActive
                ? "dealerFinance.commercialRate.active"
                : "dealerFinance.commercialRate.inactive",
            )}
          </Badge>
        )}
      </div>

      {record === undefined ? (
        <div className="space-y-2" role="status">
          <span className="sr-only">{t("dealerFinance.commercialRate.loading")}</span>
          <ProviderSkeleton variant="block" width="35%" height={32} />
          <ProviderSkeleton variant="block" width="60%" height={14} />
        </div>
      ) : record === null ? (
        <div className="border-warning-500/30 bg-warning-50 text-ink-700 flex items-start gap-2 rounded-[var(--radius-md)] border p-3 text-sm font-medium">
          <AlertTriangle aria-hidden className="text-warning-500 mt-0.5 size-4 shrink-0" />
          <p>{t("dealerFinance.commercialRate.notSet")}</p>
        </div>
      ) : (
        <div className="space-y-2">
          <p
            className={cn(
              "text-3xl font-bold tabular-nums",
              record.isActive ? "text-[var(--color-ink-body)]" : "text-[var(--color-muted)]",
            )}
          >
            <bdi>{formatFinancePercent(record.rate, i18n.language)}</bdi>
          </p>
          {record.updatedAt && (
            <p className="text-xs text-[var(--color-muted)]">
              {t("dealerFinance.commercialRate.updatedAt", {
                date: formatFinanceDate(record.updatedAt, i18n.language),
              })}
            </p>
          )}
          {!record.isActive && (
            <p
              role="note"
              className="border-warning-500/30 bg-warning-50 text-ink-700 flex items-start gap-2 rounded-[var(--radius-md)] border p-3 text-sm"
            >
              <AlertTriangle aria-hidden className="text-warning-500 mt-0.5 size-4 shrink-0" />
              {t("dealerFinance.commercialRate.inactiveWarning")}
            </p>
          )}
        </div>
      )}

      {record !== undefined && (
        <Button
          type="button"
          variant={record === null ? "default" : "outline"}
          className="h-11 w-full sm:w-auto"
          onClick={() => setEditing(true)}
        >
          {record === null ? (
            <Plus aria-hidden className="size-4" />
          ) : (
            <Pencil aria-hidden className="size-4" />
          )}
          {t(
            record === null
              ? "dealerFinance.commercialRate.set"
              : "dealerFinance.commercialRate.edit",
          )}
        </Button>
      )}

      {editing && (
        <CommercialRateEditor
          dealerId={dealerId}
          dealerName={dealerName}
          onClose={() => setEditing(false)}
        />
      )}
    </ProviderCard>
  );
}
