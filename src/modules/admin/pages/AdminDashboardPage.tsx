import { useTranslation } from "react-i18next";
import { StatusBadge } from "../components/shared/StatusBadge";
import { formatDate } from "@shared/lib/formatDate";
import { Can } from "@shared/auth/Can";
import { usePermissions } from "@shared/auth/usePermissions";
import { SuppliersWithoutRateAlert } from "@modules/dealer-finance/components/CommissionSetupAlert";
import {
  DashboardWidget,
  WidgetEmpty,
  WidgetError,
  WidgetSkeleton,
} from "../components/dashboard/DashboardWidget";
import { FollowUpList } from "../components/dashboard/FollowUpList";
import { LatestOrders } from "../components/dashboard/LatestOrders";
import { OverviewStats } from "../components/dashboard/OverviewStats";
import { QuickActions } from "../components/dashboard/QuickActions";
import { RevenueTrend } from "../components/dashboard/RevenueTrend";
import { isAdminFeatureAvailable } from "../config/featureCapabilities";
import { auditEntityLabel } from "../lib/auditEntityLabel";
import { useAdminProvidersQuery, useAuditLogsQuery } from "../hooks/useAdminQueries";

/**
 * Admin home. Every widget reads the API of the section it links to and loads,
 * fails and retries on its own, so one failing section never blanks the page.
 */
export function AdminDashboardPage() {
  const { t } = useTranslation();
  const { can } = usePermissions();
  const canViewRevenue = can("subscriptions.view");
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-ink-body)]">
          {t("superAdmin.dashboard.title")}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {t("superAdmin.dashboard.subtitle")}
        </p>
      </header>

      <SuppliersWithoutRateAlert />

      <OverviewStats />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {canViewRevenue && <RevenueTrend className="xl:col-span-2" />}
        <FollowUpList className={canViewRevenue ? undefined : "xl:col-span-3"} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Can permission="orders.view">
          <LatestOrders />
        </Can>
        <Can permission="audit.view">
          <RecentActivity />
        </Can>
        {isAdminFeatureAvailable("providers") && (
          <Can permission="providers.view">
            <PendingProviders />
          </Can>
        )}
      </div>

      <QuickActions />
    </div>
  );
}

function RecentActivity() {
  const { t, i18n } = useTranslation();
  const { data, isLoading, isError, refetch } = useAuditLogsQuery({ page: 1, pageSize: 6 });
  return (
    <DashboardWidget title={t("superAdmin.dashboard.widgets.recentActivity")} to="/admin/audit">
      {isLoading ? (
        <WidgetSkeleton rows={6} />
      ) : isError ? (
        <WidgetError onRetry={() => void refetch()} />
      ) : !data?.items?.length ? (
        <WidgetEmpty />
      ) : (
        <ul className="flex flex-col">
          {data.items.slice(0, 6).map((log) => (
            <li
              key={log.id}
              className="flex min-h-11 items-center justify-between gap-2 border-b border-[var(--color-divider)] py-2 last:border-0"
            >
              <div className="flex items-center gap-2 overflow-hidden">
                <StatusBadge status={log.action} kind="audit" />
                <span className="truncate text-sm text-[var(--color-ink-body)]">
                  {auditEntityLabel(log.entityType, t)}
                  {log.entityId && (
                    <>
                      {" "}
                      <bdi>#{log.entityId}</bdi>
                    </>
                  )}
                </span>
              </div>
              <span className="shrink-0 text-xs text-[var(--color-muted)]">
                {formatDate(log.createdAt, i18n.language)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidget>
  );
}

function PendingProviders() {
  const { t, i18n } = useTranslation();
  const { data, isLoading, isError, refetch } = useAdminProvidersQuery("pending");
  return (
    <DashboardWidget
      title={t("superAdmin.dashboard.widgets.pendingProviders")}
      to="/admin/providers"
    >
      {isLoading ? (
        <WidgetSkeleton rows={5} />
      ) : isError ? (
        <WidgetError onRetry={() => void refetch()} />
      ) : !data?.length ? (
        <WidgetEmpty />
      ) : (
        <ul className="flex flex-col">
          {data.slice(0, 5).map((provider) => (
            <li
              key={provider.id}
              className="flex min-h-11 items-center justify-between gap-2 border-b border-[var(--color-divider)] py-2 last:border-0"
            >
              <span className="truncate text-sm font-medium text-[var(--color-ink-body)]">
                {provider.companyName}
              </span>
              <span className="shrink-0 text-xs text-[var(--color-muted)]">
                {formatDate(provider.createdAt, i18n.language)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidget>
  );
}
