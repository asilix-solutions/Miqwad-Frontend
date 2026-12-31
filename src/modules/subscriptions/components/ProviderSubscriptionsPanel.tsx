/**
 * @file ProviderSubscriptionsPanel.tsx
 * @description «اشتراكات المزودين» tab of the admin Subscriptions section: every
 * workshop and scrap subscription, newest first. State comes from the dates (an
 * ended subscription keeps the wire status Active), and an invoice means the
 * provider paid for it. The backend has no cancel or edit.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataTableColumn } from "@shared/components/DataTable";
import { formatDate } from "@shared/lib/formatDate";
import { useProviderSubscriptions } from "../hooks/useSubscriptionQueries";
import { subscriptionPhase } from "../lib/providerSubscriptionPhase";
import type { ProviderSubscription } from "../types";

const PAGE_SIZE = 20;
const PHASE_TONES = { active: "success", upcoming: "info", expired: "neutral" } as const;

export function ProviderSubscriptionsPanel() {
  const { t, i18n } = useTranslation();
  const [pageNumber, setPageNumber] = useState(1);
  const q = useProviderSubscriptions({ pageNumber, pageSize: PAGE_SIZE });
  const totalPages = Math.max(1, q.data?.totalPages ?? 1);

  const columns: DataTableColumn<ProviderSubscription>[] = [
    {
      key: "userFullName",
      header: t("superAdmin.subscriptions.columns.providerName"),
      render: (row) => <span className="font-medium">{row.userFullName ?? `#${row.userId}`}</span>,
    },
    {
      key: "subscriptionPlanName",
      header: t("superAdmin.subscriptions.columns.planName"),
      render: (row) => row.subscriptionPlanName ?? "—",
    },
    {
      key: "startDate",
      header: t("superAdmin.subscriptions.columns.startDate"),
      render: (row) => formatDate(row.startDate, i18n.language),
    },
    {
      key: "endDate",
      header: t("superAdmin.subscriptions.columns.endDate"),
      render: (row) => formatDate(row.endDate, i18n.language),
    },
    {
      key: "status",
      header: t("superAdmin.subscriptions.columns.status"),
      render: (row) => {
        const phase = subscriptionPhase(row);
        return <Badge tone={PHASE_TONES[phase]}>{t(`providerSubscription.phase.${phase}`)}</Badge>;
      },
    },
    {
      key: "invoiceId",
      header: t("superAdmin.subscriptions.columns.payment"),
      render: (row) =>
        row.invoiceId == null
          ? t("superAdmin.subscriptions.payment.granted")
          : t("superAdmin.subscriptions.payment.paid", { invoice: row.invoiceId }),
    },
  ];

  return (
    <div className="space-y-4">
      <DataTable
        columns={columns}
        rows={q.data?.items ?? []}
        isLoading={q.isPending}
        isError={q.isError}
        errorText={t("superAdmin.subscriptions.loadFailed")}
        emptyText={t("superAdmin.subscriptions.empty")}
        getRowKey={(row) => String(row.id)}
      />
      {q.isError && (
        <Button variant="outline" onClick={() => void q.refetch()}>
          {t("common.retry")}
        </Button>
      )}
      {totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm">
          <Button
            variant="outline"
            size="sm"
            disabled={q.isFetching || pageNumber <= 1}
            onClick={() => setPageNumber(pageNumber - 1)}
          >
            {t("common.back")}
          </Button>
          <bdi className="tabular-nums">
            {pageNumber} / {totalPages}
          </bdi>
          <Button
            variant="outline"
            size="sm"
            disabled={q.isFetching || pageNumber >= totalPages}
            onClick={() => setPageNumber(pageNumber + 1)}
          >
            {t("common.next")}
          </Button>
        </nav>
      )}
    </div>
  );
}
