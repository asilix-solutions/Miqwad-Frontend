/**
 * @file ProviderSubscriptionView.tsx
 *
 * The provider "الاشتراك" page, shared by the workshop and scrap dashboards.
 * Read-only: it shows what the backend holds for the signed-in provider.
 *
 *   1. Current subscription — `GET /api/ProviderSubscriptions/active`
 *      (404 / null → "no active subscription").
 *   2. Plan price + duration — `GET /api/SubscriptionPlans/{id}` (optional;
 *      hidden when the backend refuses or lacks the fields).
 *   3. History — `GET /api/ProviderSubscriptions/user/{me}` (optional; hidden
 *      when refused). Also tells an unsubscribed provider when the last
 *      subscription ended.
 *
 * Salvage specialists need a PAID subscription (one bought through checkout,
 * so it has an invoice) to be listed publicly, send quotations and send chat
 * messages; an admin-granted one is active but unlocks none of that (backend
 * docs v2.0.0 «Subscriptions» §1). Workshops need any active subscription.
 *
 * There is no renew/subscribe action: `POST /ProviderSubscriptions/checkout`
 * refuses workshops and scrap accounts (see AvailablePlans.tsx).
 */

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CreditCard, History, Info } from "lucide-react";
import {
  ProviderCard,
  ProviderDataView,
  ProviderEmptyState,
  ProviderPageHeader,
  ProviderSkeleton,
  ProviderStatusPill,
  type ColumnDef,
} from "@shared/provider-ui";
import { useAppSelector } from "@app/store";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import {
  useMyActiveSubscription,
  useMySubscriptionHistory,
  useSubscriptionPlanDetails,
} from "../hooks/useSubscriptionQueries";
import {
  subscriptionDaysLeft,
  subscriptionPhase,
  subscriptionPhaseTone,
  subscriptionRemainingPercent,
} from "../lib/providerSubscriptionPhase";
import type { ProviderSubscription } from "../types";
import { AvailablePlans } from "./AvailablePlans";

// ── Helpers ───────────────────────────────────────────────────────────────────

function useFormatDay() {
  const { i18n } = useTranslation();
  const locale = i18n.language.startsWith("ar") ? "ar-SA" : "en-US";
  return (iso: string): string => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  };
}

function useCurrentUserId(): number | null {
  const rawId = useAppSelector((s) => s.auth.user?.id);
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function PhasePill({ sub }: { sub: ProviderSubscription }) {
  const { t } = useTranslation();
  const phase = subscriptionPhase(sub);
  const tone = subscriptionPhaseTone(phase, subscriptionDaysLeft(sub.endDate));
  return <ProviderStatusPill tone={tone} label={t(`providerSubscription.phase.${phase}`)} />;
}

function DetailItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[var(--color-muted)]">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-[var(--color-ink-body)]">{children}</dd>
    </div>
  );
}

// ── Current subscription ─────────────────────────────────────────────────────

function CurrentSubscriptionSkeleton() {
  return (
    <ProviderCard className="space-y-5">
      <div className="space-y-3">
        <ProviderSkeleton variant="line" width="25%" height={14} />
        <ProviderSkeleton variant="line" width="45%" height={28} />
      </div>
      <ProviderSkeleton variant="block" height={10} className="rounded-full" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <ProviderSkeleton key={i} variant="line" width="80%" height={32} />
        ))}
      </div>
    </ProviderCard>
  );
}

/** Whose dashboard renders the page — the entitlement rules differ. */
export type SubscriptionProviderKind = "workshop" | "scrap";

interface CurrentSubscriptionCardProps {
  sub: ProviderSubscription;
  providerKind: SubscriptionProviderKind;
}

function CurrentSubscriptionCard({ sub, providerKind }: CurrentSubscriptionCardProps) {
  const { t } = useTranslation();
  const formatDay = useFormatDay();
  const planQuery = useSubscriptionPlanDetails(sub.subscriptionPlanId);
  const plan = planQuery.data;

  const phase = subscriptionPhase(sub);
  const daysLeft = subscriptionDaysLeft(sub.endDate);
  const remainingPct = subscriptionRemainingPercent(sub);
  const tone = subscriptionPhaseTone(phase, daysLeft);
  const barColor =
    tone === "success"
      ? "var(--color-success-500)"
      : tone === "warning"
        ? "var(--color-warning-500)"
        : tone === "info"
          ? "var(--color-info-500)"
          : "var(--color-danger-500)";
  // No invoice = granted by an admin, not bought (backend docs §1).
  const isUnpaidScrap = providerKind === "scrap" && phase !== "expired" && sub.invoiceId == null;

  const planName = sub.subscriptionPlanName ?? plan?.name ?? t("providerSubscription.unnamedPlan");
  const remainingText =
    phase === "upcoming"
      ? t("providerSubscription.startsOn", { date: formatDay(sub.startDate) })
      : phase === "expired"
        ? t("providerSubscription.phase.expired")
        : t("providerSubscription.daysLeft", { days: daysLeft });

  return (
    <ProviderCard style={{ borderTop: "4px solid var(--color-brand-orange)" }}>
      {/* Identity */}
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-[var(--color-muted)]">
            {t("providerSubscription.currentPlan")}
          </p>
          <h2 className="mb-2 text-2xl leading-tight font-[var(--font-display)] font-bold break-words text-[var(--color-ink-body)]">
            {planName}
          </h2>
          <PhasePill sub={sub} />
          {plan?.description && (
            <p className="mt-3 max-w-prose text-sm text-[var(--color-muted)]">{plan.description}</p>
          )}
        </div>
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-brand-50)]"
          aria-hidden
        >
          <CreditCard className="h-6 w-6 text-[var(--color-brand-orange)]" />
        </div>
      </div>

      {/* Remaining time */}
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-xs text-[var(--color-muted)]">
            {t("providerSubscription.remainingLabel")}
          </span>
          <span className="text-sm font-bold" style={{ color: barColor }}>
            {remainingText}
          </span>
        </div>
        {phase === "active" && (
          <div
            className="relative h-2.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: "var(--color-divider)" }}
            role="progressbar"
            aria-valuenow={remainingPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={remainingText}
          >
            <div
              className="absolute inset-y-0 start-0 rounded-full"
              style={{
                width: `${remainingPct}%`,
                backgroundColor: barColor,
                transition: "width var(--dur-slow) var(--ease-provider)",
              }}
            />
          </div>
        )}
      </div>

      {isUnpaidScrap && (
        <div
          role="note"
          className="mb-6 flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-warning-500)] bg-[color-mix(in_srgb,var(--color-warning-500)_10%,transparent)] p-3"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning-500)]" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-[var(--color-ink-body)]">
              {t("providerSubscription.unpaidScrapTitle")}
            </p>
            <p className="text-[var(--color-muted)]">{t("providerSubscription.unpaidScrapBody")}</p>
          </div>
        </div>
      )}

      {/* Facts */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-[var(--color-divider)] pt-5 sm:grid-cols-3 lg:grid-cols-5">
        <DetailItem label={t("providerSubscription.startDate")}>
          {formatDay(sub.startDate)}
        </DetailItem>
        <DetailItem label={t("providerSubscription.endDate")}>{formatDay(sub.endDate)}</DetailItem>
        {plan?.durationInDays != null && (
          <DetailItem label={t("providerSubscription.duration")}>
            {t("providerSubscription.durationDays", { days: plan.durationInDays })}
          </DetailItem>
        )}
        {plan?.totalPrice != null && (
          <DetailItem label={t("providerSubscription.totalPrice")}>
            <FinanceMoney value={plan.totalPrice} />
            {plan.price != null && plan.taxAmount != null && (
              <span className="mt-1 block text-xs font-normal text-[var(--color-muted)]">
                {t("providerSubscription.priceBeforeTax")} <FinanceMoney value={plan.price} /> ·{" "}
                {t("providerSubscription.taxAmount")} <FinanceMoney value={plan.taxAmount} />
              </span>
            )}
          </DetailItem>
        )}
        {plan?.totalPrice == null && plan?.price != null && (
          <DetailItem label={t("providerSubscription.price")}>
            <FinanceMoney value={plan.price} />
          </DetailItem>
        )}
        {sub.invoiceId != null && (
          <DetailItem label={t("providerSubscription.invoice")}>
            <bdi>#{sub.invoiceId}</bdi>
          </DetailItem>
        )}
      </dl>
    </ProviderCard>
  );
}

// ── No active subscription ───────────────────────────────────────────────────

function NoActiveSubscription({ lastEnded }: { lastEnded: ProviderSubscription | null }) {
  const { t } = useTranslation();
  const formatDay = useFormatDay();
  const description = lastEnded
    ? t("providerSubscription.lastEnded", {
        plan: lastEnded.subscriptionPlanName ?? t("providerSubscription.unnamedPlan"),
        date: formatDay(lastEnded.endDate),
      })
    : t("providerSubscription.noActiveDescription");

  return (
    <ProviderCard>
      <ProviderEmptyState
        icon={<CreditCard className="h-10 w-10" aria-hidden />}
        title={t("providerSubscription.noActiveTitle")}
        description={description}
      />
    </ProviderCard>
  );
}

// ── History ──────────────────────────────────────────────────────────────────

function SubscriptionHistory({ items }: { items: ProviderSubscription[] }) {
  const { t } = useTranslation();
  const formatDay = useFormatDay();

  const columns: ColumnDef<ProviderSubscription>[] = [
    {
      key: "plan",
      header: t("providerSubscription.history.plan"),
      primary: true,
      render: (row) => (
        <span className="font-semibold text-[var(--color-ink-body)]">
          {row.subscriptionPlanName ?? t("providerSubscription.unnamedPlan")}
        </span>
      ),
    },
    {
      key: "start",
      header: t("providerSubscription.startDate"),
      render: (row) => formatDay(row.startDate),
    },
    {
      key: "end",
      header: t("providerSubscription.endDate"),
      render: (row) => formatDay(row.endDate),
    },
    {
      key: "status",
      header: t("providerSubscription.history.status"),
      render: (row) => <PhasePill sub={row} />,
    },
  ];

  return (
    <section aria-labelledby="provider-subscription-history" className="space-y-3">
      <h3
        id="provider-subscription-history"
        className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink-body)]"
      >
        <History className="h-4 w-4 text-[var(--color-muted)]" aria-hidden />
        {t("providerSubscription.history.title")}
      </h3>
      <ProviderDataView columns={columns} rows={items} getRowKey={(row) => String(row.id)} />
    </section>
  );
}

// ── Page body ────────────────────────────────────────────────────────────────

export function ProviderSubscriptionView({
  providerKind,
}: {
  providerKind: SubscriptionProviderKind;
}) {
  const { t } = useTranslation();
  const userId = useCurrentUserId();
  const activeQuery = useMyActiveSubscription();
  const historyQuery = useMySubscriptionHistory(userId);

  const active = activeQuery.data ?? null;
  const history = historyQuery.data?.items ?? [];
  const lastEnded = history.find((item) => subscriptionPhase(item) === "expired") ?? null;

  return (
    <div className="provider-fade-up space-y-6">
      <ProviderPageHeader
        icon={<CreditCard className="h-5 w-5" aria-hidden />}
        title={t("providerSubscription.title")}
        subtitle={t("providerSubscription.subtitle")}
      />

      {activeQuery.isLoading && <CurrentSubscriptionSkeleton />}

      {activeQuery.isError && (
        <ProviderEmptyState
          icon={<CreditCard className="h-10 w-10" aria-hidden />}
          title={t("common.errorTitle")}
          description={t("common.errorRetry")}
          action={
            <button
              type="button"
              onClick={() => void activeQuery.refetch()}
              disabled={activeQuery.isFetching}
              className="inline-flex h-9 items-center rounded-[var(--radius-md)] border border-[var(--color-divider)] px-4 text-sm font-medium text-[var(--color-ink-body)] transition-colors duration-[var(--dur-fast)] hover:bg-[var(--color-surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]/40 focus-visible:outline-none disabled:opacity-60"
            >
              {t("common.retry")}
            </button>
          }
        />
      )}

      {activeQuery.isSuccess && (
        <div className="provider-fade-up" style={{ animationDelay: "40ms" }}>
          {active ? (
            <CurrentSubscriptionCard sub={active} providerKind={providerKind} />
          ) : (
            <NoActiveSubscription lastEnded={lastEnded} />
          )}
        </div>
      )}

      {activeQuery.isSuccess && !active && <AvailablePlans providerKind={providerKind} />}

      {activeQuery.isSuccess && history.length > 0 && (
        <div className="provider-fade-up" style={{ animationDelay: "80ms" }}>
          <SubscriptionHistory items={history} />
        </div>
      )}
    </div>
  );
}
