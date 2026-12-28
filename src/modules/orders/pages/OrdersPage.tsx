/**
 * @file OrdersPage.tsx
 * @description Admin Orders list page — Phase 2 visual polish + management
 * UX: colored status badges, a light stats strip, a filter + sort toolbar,
 * and pagination. Supports view (GET /{id}), update (PUT), delete. No
 * create — orders are created by customers, not admins.
 *
 * LIVE-CONFIRMED against GET /api/Orders: FilterBy only accepts
 * "trackNumber" — any other FilterBy value (status/userId/...) returns
 * HTTP 400, which previously made the whole query fail whenever such a
 * filter was active. So only search reaches the server as
 * FilterBy=trackNumber; the date range (DateFilterBy=createdAt/FromDate/
 * ToDate) is a separate, combinable pair that works standalone.
 *
 * Type filtering is now SERVER-SIDE via the `OrderType` numeric-enum param
 * (live-verified: 200 + filtered totalCount). The dropdown value maps to a
 * number through ORDER_TYPE_MAP; "all" omits the param. Status filtering
 * (via the stats strip) is server-side too, through `Statuses`.
 */
import { useNavigate, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, Pencil, PackageOpen, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
} from "@/components/ui/pagination";
import { DataTable, type DataTableColumn } from "@shared/components/DataTable";
import { Can } from "@shared/auth/Can";
import { dayBoundary } from "@shared/lib/dayBoundary";
import { cn } from "@shared/lib/utils";
import { useOrdersList } from "../hooks/useOrdersQueries";
import type { Order, OrderStatus, OrderType } from "../types";
import {
  orderStatusToNumber,
  paymentMethodToI18nKey,
  ORDER_TYPE_MAP,
  ORDER_TYPE_OPTIONS,
} from "../lib/orderEnums";
import type { OrderCountFilters } from "../lib/orderStatusCounts";
import { formatRelativeDate } from "@shared/lib/formatRelativeDate";
import { OrderDetailDialog } from "../components/OrderDetailDialog";
import { OrderUpdateDialog } from "../components/OrderUpdateDialog";
import { OrderDeleteDialog } from "../components/OrderDeleteDialog";
import { OrderStatusBadge } from "../components/OrderStatusBadge";
import { OrderTypeBadge } from "../components/OrderTypeBadge";
import { OrderStatsStrip } from "../components/OrderStatsStrip";
import { OrderFilters, type OrderSortBy } from "../components/OrderFilters";

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 400;

export function OrdersPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();
  const [pageNumber, setPageNumber] = useState(1);

  const [search, setSearch] = useState("");
  // What the server is asked for: the typed text once typing pauses.
  const [appliedSearch, setAppliedSearch] = useState("");
  const [status, setStatus] = useState<OrderStatus | "all">("all");
  const [type, setType] = useState<OrderType | "all">(() => {
    // `?type=SpareParts` (admin dashboard) opens the list already filtered.
    const linkedType = searchParams.get("type");
    return ORDER_TYPE_OPTIONS.find((option) => option === linkedType) ?? "all";
  });
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState<OrderSortBy>("createdAt");
  const [sortDescending, setSortDescending] = useState(true);

  useEffect(() => {
    setPageNumber(1);
  }, [appliedSearch, status, type, fromDate, toDate, sortBy, sortDescending]);

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Everything but status, shared by the list and the per-status counts.
  // "all" → omit the param; otherwise the numeric enum via the shared map.
  const filters = useMemo<OrderCountFilters>(
    () => ({
      filterBy: appliedSearch ? "trackNumber" : undefined,
      filterValue: appliedSearch || undefined,
      dateFilterBy: fromDate || toDate ? "createdAt" : undefined,
      fromDate: fromDate ? dayBoundary(fromDate, "start") : undefined,
      toDate: toDate ? dayBoundary(toDate, "end") : undefined,
      orderType: type === "all" ? undefined : ORDER_TYPE_MAP[type].number,
    }),
    [appliedSearch, fromDate, toDate, type],
  );

  const q = useOrdersList({
    pageNumber,
    pageSize: PAGE_SIZE,
    sortBy,
    sortDescending,
    ...filters,
    status: status === "all" ? undefined : orderStatusToNumber(status),
  });
  const items = q.data?.items ?? [];
  const totalPages = q.data?.totalPages ?? 1;

  const hasActiveFilters = Boolean(
    search.trim() || status !== "all" || type !== "all" || fromDate || toDate,
  );

  const clearFilters = () => {
    setSearch("");
    setStatus("all");
    setType("all");
    setFromDate("");
    setToDate("");
  };

  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // `?order=<id>` (e.g. a spare-parts "new order" notification) opens that
  // order's detail once; closing the dialog drops the parameter.
  const linkedOrderId = searchParams.get("order");
  const [openedLink, setOpenedLink] = useState<string | null>(null);
  if (linkedOrderId && linkedOrderId !== openedLink) {
    setOpenedLink(linkedOrderId);
    setDetailOrderId(linkedOrderId);
    setDetailOpen(true);
  } else if (!linkedOrderId && openedLink) {
    setOpenedLink(null);
  }
  const onDetailOpenChange = (open: boolean) => {
    setDetailOpen(open);
    if (!open && linkedOrderId) {
      setSearchParams(
        (params) => {
          params.delete("order");
          return params;
        },
        { replace: true },
      );
    }
  };

  const [editOrder, setEditOrder] = useState<Order | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const [deleteOrder, setDeleteOrder] = useState<Order | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const openDetail = (order: Order) => {
    if (order.type === "TowTruck") {
      navigate(`/admin/tow-truck/${order.id}`);
      return;
    }
    setDetailOrderId(order.id);
    setDetailOpen(true);
  };

  const openEdit = (order: Order) => {
    setEditOrder(order);
    setEditOpen(true);
  };

  const openDelete = (order: Order) => {
    setDeleteOrder(order);
    setDeleteOpen(true);
  };

  const columns: DataTableColumn<Order>[] = [
    {
      key: "trackNumber",
      header: t("orders.columns.trackNumber"),
      render: (row) => row.trackNumber || "—",
    },
    { key: "userFullName", header: t("orders.columns.userFullName") },
    {
      key: "type",
      header: t("orders.columns.type"),
      render: (row) => <OrderTypeBadge type={row.type} />,
    },
    {
      key: "status",
      header: t("orders.columns.status"),
      render: (row) => <OrderStatusBadge status={row.status} />,
    },
    {
      key: "paymentMethod",
      header: t("orders.columns.paymentMethod"),
      render: (row) => t(paymentMethodToI18nKey(row.paymentMethod)),
    },
    {
      key: "createdAt",
      header: t("orders.columns.createdAt"),
      render: (row) => (row.createdAt ? formatRelativeDate(row.createdAt, i18n.language) : "—"),
    },
    {
      key: "actions",
      header: t("orders.columns.actions"),
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={t("orders.actions.view")}
            onClick={() => openDetail(row)}
          >
            <Eye className="size-4" />
          </Button>
          {row.type !== "TowTruck" && (
            <Can permission="orders.manage">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title={t("orders.actions.edit")}
                onClick={() => openEdit(row)}
              >
                <Pencil className="size-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title={t("orders.actions.delete")}
                onClick={() => openDelete(row)}
              >
                <Trash2 className="text-danger-500 size-4" />
              </Button>
            </Can>
          )}
        </div>
      ),
      className: "text-end",
    },
  ];

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-ink-body)]">{t("orders.title")}</h1>
          <p className="text-sm text-[var(--color-muted)]">{t("orders.subtitle")}</p>
        </div>
        {q.isError && (
          <Button type="button" variant="outline" onClick={() => q.refetch()}>
            <RotateCw className="size-4" />
            {t("common.retry")}
          </Button>
        )}
      </div>

      <OrderStatsStrip
        filters={filters}
        activeStatus={status}
        onStatusClick={(s) => setStatus(s)}
      />

      <OrderFilters
        search={search}
        onSearchChange={setSearch}
        type={type}
        onTypeChange={setType}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        sortDescending={sortDescending}
        onSortDescendingChange={setSortDescending}
        onClear={clearFilters}
        hasActiveFilters={hasActiveFilters}
      />

      <DataTable<Order>
        columns={columns}
        rows={items}
        isLoading={q.isLoading}
        isError={q.isError}
        errorText={t("orders.error")}
        emptyText={t(hasActiveFilters ? "orders.noResults" : "orders.emptyDescription")}
        containerClassName={cn("transition-opacity", q.isPlaceholderData && "opacity-60")}
        getRowKey={(row) => row.id}
      />

      {!q.isLoading && !q.isError && items.length === 0 && !hasActiveFilters && (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <PackageOpen className="size-8 text-[var(--color-muted)]" />
          <p className="text-sm font-medium text-[var(--color-ink-body)]">
            {t("orders.emptyTitle")}
          </p>
        </div>
      )}

      {totalPages > 1 && (
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationLink
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                className={
                  pageNumber === 1
                    ? "pointer-events-none cursor-default gap-1 px-2.5 opacity-50"
                    : "cursor-pointer gap-1 px-2.5"
                }
                aria-label={t("common.back")}
              >
                {t("common.back")}
              </PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <span className="px-4 text-sm text-[var(--color-muted)]">
                {pageNumber} / {totalPages}
              </span>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink
                onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
                className={
                  pageNumber === totalPages
                    ? "pointer-events-none cursor-default gap-1 px-2.5 opacity-50"
                    : "cursor-pointer gap-1 px-2.5"
                }
                aria-label={t("common.next")}
              >
                {t("common.next")}
              </PaginationLink>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}

      {detailOpen && (
        <OrderDetailDialog orderId={detailOrderId} open={detailOpen} onOpenChange={onDetailOpenChange} />
      )}

      {editOpen && editOrder && (
        <OrderUpdateDialog order={editOrder} open={editOpen} onOpenChange={setEditOpen} />
      )}

      {deleteOpen && (
        <OrderDeleteDialog order={deleteOrder} open={deleteOpen} onOpenChange={setDeleteOpen} />
      )}
    </div>
  );
}
