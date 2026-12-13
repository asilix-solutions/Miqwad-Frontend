import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTowTruckDetail, useTowTruckQueue, TOW_PAGE_SIZE } from "../hooks/useTowTruckQueries";
import { TowTruckQuickPreviewDrawer } from "../components/TowTruckQuickPreviewDrawer";
import { TowTruckQueueList } from "../components/TowTruckQueueList";
import { TowTruckCorridorExplorer } from "../components/TowTruckCorridorExplorer";
import { TowTruckNetworkModal } from "../components/TowTruckNetworkModal";
import { useAvailableRoadsQuery } from "@modules/admin/hooks/useRoadsQueries";
import { TowTruckQueueSearchFilter } from "../components/TowTruckQueueSearchFilter";
import { resolveTowTruckWorkspace, workspaceToServiceType } from "../lib/towTruckWorkspace";
import { formatTowTruckSyncTime } from "../lib/towTruckDate";
import { readFailureMessage } from "../lib/assignmentFeedback";
import { driverOperationKey, readDriverJournal } from "../lib/driverOperationGuards";
import { operationLocked, type DriverOperationState } from "../lib/driverOperations";
import { cancellationBlocks } from "../lib/cancellationJournal";
import { readQueueReturn, safeQueueUrl, restoreQueuePosition } from "../lib/queueContinuity";
import "../towTruck.css";

function Loading() {
  const { t } = useTranslation();
  return (
    <div className="tow-empty" role="status">
      <p>{t("towTruck.loading")}</p>
    </div>
  );
}
function ReadError({
  retry,
  stale = false,
  error,
}: {
  retry: () => void;
  stale?: boolean;
  error: unknown;
}) {
  const { t } = useTranslation();
  return (
    <div className="tow-read-error" role="alert">
      <AlertCircle size={20} aria-hidden="true" />
      <div>
        <strong>{t(`towTruck.${stale ? "stale" : "errorTitle"}`)}</strong>
        <p>{t(`towTruck.${readFailureMessage(error)}`)}</p>
        <Button variant="outline" size="sm" onClick={retry}>
          {t("towTruck.retry")}
        </Button>
      </div>
    </div>
  );
}

// Reference browsing stays secondary and mounts its read queries only on demand.
function QueueReferences() {
  const [selectedCorridorId, setSelectedCorridorId] = useState<number | null>(null);
  const [isNetworkModalOpen, setIsNetworkModalOpen] = useState(false);
  const roads = useAvailableRoadsQuery();
  return (
    <>
      <TowTruckCorridorExplorer
        selectedCorridorId={selectedCorridorId}
        onSelectCorridor={setSelectedCorridorId}
        onOpenNetworkView={() => setIsNetworkModalOpen(true)}
      />
      <TowTruckNetworkModal
        open={isNetworkModalOpen}
        onClose={() => setIsNetworkModalOpen(false)}
        roads={roads.data ?? []}
        selectedCorridorId={selectedCorridorId}
        onSelectCorridor={setSelectedCorridorId}
      />
    </>
  );
}

export function TowTruckOperationsPage() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const workspace = resolveTowTruckWorkspace(location.pathname);
  const numericServiceType = workspaceToServiceType(workspace);
  const [referencesOpen, setReferencesOpen] = useState(false);

  useEffect(() => {
    const rawServiceType = params.get("serviceType");
    if (rawServiceType === "intracity" || rawServiceType === "intercity") {
      const next = new URLSearchParams(params);
      next.delete("serviceType");
      const qs = next.toString();
      navigate(`/admin/tow-truck/${rawServiceType}${qs ? `?${qs}` : ""}`, { replace: true });
    }
  }, [params, navigate]);

  const previewId = params.get("preview") || params.get("orderId");
  const validPreviewId =
    !!previewId && /^[1-9]\d*$/.test(previewId) && Number.isSafeInteger(Number(previewId));
  const requestedPage = Number(params.get("page") ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const trackSearch = params.get("trackNumber")?.trim() ?? "";
  const queue = useTowTruckQueue(page, trackSearch, numericServiceType);
  const detail = useTowTruckDetail(validPreviewId ? previewId : undefined);
  const queueRef = useRef<HTMLDivElement>(null);
  const queueHeading = useRef<HTMLHeadingElement>(null);
  const restoredEntry = useRef<string | null>(null);
  const interruptedEntry = useRef<string | null>(null);
  const queueUrl = safeQueueUrl(`${location.pathname}${location.search}`) ?? "/admin/tow-truck";
  const returnContext = useMemo(() => readQueueReturn(location.state), [location.state]);
  const focusQueueHeading =
    !!location.state &&
    typeof location.state === "object" &&
    location.state.focusQueueHeading === true;
  const totalPages = Math.max(1, queue.data?.totalPages ?? 1);
  const updating = queue.isFetching || detail.isFetching;
  const hasCurrentData = !!queue.data && !queue.isPlaceholderData && queue.data.page === page;
  const syncTime = hasCurrentData
    ? formatTowTruckSyncTime(queue.dataUpdatedAt, i18n.language)
    : null;
  const updatedText = syncTime
    ? t("towTruck.updated", { time: syncTime })
    : t("towTruck.notUpdated");

  useEffect(() => {
    if (
      queue.data &&
      !queue.isPlaceholderData &&
      !queue.isError &&
      !queue.isFetching &&
      page > Math.max(1, queue.data.totalPages)
    ) {
      const next = new URLSearchParams(params);
      next.set("page", String(Math.max(1, queue.data.totalPages)));
      setParams(next, { replace: true });
    }
  }, [
    queue.data,
    queue.isPlaceholderData,
    queue.isError,
    queue.isFetching,
    page,
    params,
    setParams,
  ]);

  const restoreQueueFocus = useCallback(() => {
    if (
      validPreviewId ||
      restoredEntry.current === location.key ||
      interruptedEntry.current === location.key ||
      document.querySelector('[data-tow-preview][data-state="open"]')
    )
      return;
    if (queue.isPending || queue.isPlaceholderData || (!hasCurrentData && !queue.isError)) return;
    const context = returnContext?.url === queueUrl ? returnContext : null;
    if (restoreQueuePosition(queueRef.current, queueHeading.current, context)) {
      if (!context && focusQueueHeading) window.scrollTo({ top: 0, behavior: "instant" });
      restoredEntry.current = location.key;
    }
  }, [
    validPreviewId,
    location.key,
    queue.isPending,
    queue.isPlaceholderData,
    queue.isError,
    hasCurrentData,
    returnContext,
    focusQueueHeading,
    queueUrl,
  ]);

  useEffect(() => {
    if (
      validPreviewId ||
      (!returnContext && !focusQueueHeading) ||
      (returnContext && returnContext.url !== queueUrl)
    )
      return;
    // Do not steal focus if the operator starts another task while the list is loading.
    const interrupt = () => {
      interruptedEntry.current = location.key;
    };
    document.addEventListener("pointerdown", interrupt, { once: true });
    document.addEventListener("keydown", interrupt, { once: true });
    const frame = requestAnimationFrame(restoreQueueFocus);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", interrupt);
      document.removeEventListener("keydown", interrupt);
    };
  }, [validPreviewId, returnContext, focusQueueHeading, queueUrl, location.key, restoreQueueFocus]);

  const refresh = () => {
    void queue.refetch();
    if (validPreviewId) void detail.refetch();
  };
  const changePage = (value: number) => {
    const next = new URLSearchParams(params);
    if (value > 1) next.set("page", String(value));
    else next.delete("page");
    setParams(next);
    queueHeading.current?.focus({ preventScroll: true });
    queueRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  };
  const handleTrackSearchSubmit = (value: string) => {
    const next = new URLSearchParams(params);
    if (value.trim()) next.set("trackNumber", value.trim());
    else next.delete("trackNumber");
    next.delete("page");
    setParams(next);
  };
  const handleTrackSearchClear = () => handleTrackSearchSubmit("");
  // Never label a previous query's placeholder rows as current matches.
  const rawItems = useMemo(
    () => (hasCurrentData ? (queue.data?.items ?? []) : []),
    [hasCurrentData, queue.data?.items],
  );
  const previewOrder = useMemo(
    () =>
      !previewId || !validPreviewId ? null : detail.data?.id === previewId ? detail.data : null,
    [previewId, validPreviewId, detail.data],
  );

  const actor = useAppSelector((state) => state.auth.user?.id) ?? "";
  const qc = useQueryClient();
  const subscribe = useCallback((notify: () => void) => qc.getQueryCache().subscribe(notify), [qc]);
  const heldIds = useSyncExternalStore(
    subscribe,
    () => {
      if (!actor) return "";
      const driverState =
        qc.getQueryData<DriverOperationState>(driverOperationKey(actor)) ??
        readDriverJournal(actor);
      const driverLockedOrderId = operationLocked(driverState)
        ? driverState.operation?.orderId
        : undefined;
      return rawItems
        .filter((order) => {
          if (cancellationBlocks(qc, actor, order.id)) return true;
          if (driverLockedOrderId === order.id) return true;
          const assignState = qc.getQueryData<{ phase: string }>([
            "tow-truck-assignment-outcome",
            actor,
            order.id,
          ]);
          if (assignState && ["busy", "uncertain", "accepted"].includes(assignState.phase))
            return true;
          try {
            return (
              sessionStorage.getItem(`miqwad:initial-assignment:${actor}:${order.id}`) !== null
            );
          } catch {
            return true;
          }
        })
        .map((order) => order.id)
        .join(",");
    },
    () => "",
  );
  const heldSet = useMemo(() => new Set(heldIds ? heldIds.split(",") : []), [heldIds]);

  const handleSelectOrder = (id: string) => {
    const context = {
      url: queueUrl,
      orderId: id,
      control: "preview" as const,
      scrollY: window.scrollY,
    };
    // Both the underlying queue and the modal entry can restore on browser Back/Forward.
    navigate(queueUrl, { replace: true, state: { towQueueReturn: context } });
    const next = new URLSearchParams(queueUrl.split("?")[1]);
    next.set("preview", id);
    navigate(`${queueUrl.split("?")[0]}?${next}`, { state: { towQueueReturn: context } });
  };
  const handleClosePreview = () => {
    const context =
      returnContext?.url === queueUrl
        ? returnContext
        : validPreviewId
          ? {
              url: queueUrl,
              orderId: previewId,
              control: "preview" as const,
              scrollY: window.scrollY,
            }
          : null;
    navigate(queueUrl, { replace: true, state: { towQueueReturn: context } });
  };
  const queueTitle = t(
    `towTruck.${workspace === "all" ? "qAllRequests" : workspace === "intracity" ? "navIntraCityBadge" : "navInterCityBadge"}`,
  );
  return (
    <div className="tow-workspace tow-queue-page" dir={i18n.dir()}>
      <header className="tow-ql-heading">
        <h1>{t("towTruck.wsQTitle")}</h1>
        <p>{t("towTruck.wsQSubtitle")}</p>
      </header>

      <div className="tow-workbench">
        <section ref={queueRef} className="tow-queue-panel" aria-labelledby="tow-queue-heading">
          <div className="tow-ql-toolbar">
            <div className="min-w-0">
              <h2 id="tow-queue-heading" ref={queueHeading} tabIndex={-1}>
                {queueTitle}
              </h2>
              <p className="tow-ql-minor">
                {hasCurrentData && queue.data
                  ? `${t("towTruck.wsQTotal", { total: queue.data.total })} · ${t("towTruck.qNewestFirst")}`
                  : t("towTruck.qNewestFirst")}
              </p>
            </div>
            <TowTruckQueueSearchFilter
              trackSearchValue={trackSearch}
              onTrackSearchSubmit={handleTrackSearchSubmit}
              onTrackSearchClear={handleTrackSearchClear}
              isSearching={queue.isFetching}
            />
          </div>
          {trackSearch && (
            <p className="tow-ql-search-context">
              {t("towTruck.searchActiveNotice")} <bdi>{trackSearch}</bdi>
            </p>
          )}
          <div className="tow-queue-content" aria-busy={queue.isFetching}>
            {queue.isError && (
              <ReadError retry={refresh} stale={hasCurrentData} error={queue.error} />
            )}
            {queue.isPlaceholderData ? (
              <div className="tow-empty" role="status">
                <p>{t("towTruck.qChangingResults")}</p>
              </div>
            ) : queue.isPending ? (
              <Loading />
            ) : rawItems.length > 0 ? (
              <TowTruckQueueList
                orders={rawItems}
                heldIds={heldSet}
                fromQueue={queueUrl}
                selectedOrderId={previewId ?? undefined}
                onSelectOrder={handleSelectOrder}
              />
            ) : (
              !queue.isError && (
                <div className="tow-empty" role="status">
                  <Search size={28} aria-hidden="true" />
                  <h3>
                    {t(
                      `towTruck.${trackSearch ? "noSearchResults" : page > 1 ? "emptyPage" : workspace !== "all" ? "noServiceFilterResults" : "emptyTitle"}`,
                    )}
                  </h3>
                  <p>{t("towTruck.qEmptyRead")}</p>
                  {trackSearch ? (
                    <Button variant="outline" onClick={handleTrackSearchClear}>
                      {t("towTruck.clearSearch")}
                    </Button>
                  ) : page > 1 ? (
                    <Button variant="outline" onClick={() => changePage(1)}>
                      {t("towTruck.firstPage")}
                    </Button>
                  ) : null}
                </div>
              )
            )}
          </div>
          <footer className="tow-ql-footer" id="tow-queue-pages" tabIndex={-1}>
            <div className="tow-ql-read-info">
              <span role="status">
                {hasCurrentData
                  ? t("towTruck.qLoadedBatch", { count: rawItems.length })
                  : t("towTruck.notUpdated")}
              </span>
              <span aria-hidden="true">·</span>
              <span>{queue.isFetching ? t("towTruck.syncing") : updatedText}</span>
              <button
                type="button"
                className="tow-ql-refresh"
                disabled={updating}
                onClick={refresh}
                aria-label={t("towTruck.refreshQueue")}
              >
                <RefreshCw
                  size={14}
                  className={queue.isFetching ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                {t("towTruck.refresh")}
              </button>
            </div>
            <nav className="tow-ql-pagination" aria-label={t("towTruck.pagination")}>
              <span>{t("towTruck.qPageSize", { count: TOW_PAGE_SIZE })}</span>
              <button
                type="button"
                disabled={!hasCurrentData || page <= 1 || queue.isFetching || queue.isError}
                aria-label={t("towTruck.previous")}
                onClick={() => changePage(page - 1)}
              >
                <ChevronRight className="ltr:rotate-180" aria-hidden="true" />
              </button>
              <span aria-live="polite">
                {hasCurrentData ? t("towTruck.wsQPageOf", { page, total: totalPages }) : "—"}
              </span>
              <button
                type="button"
                disabled={
                  !hasCurrentData || page >= totalPages || queue.isFetching || queue.isError
                }
                aria-label={t("towTruck.next")}
                onClick={() => changePage(page + 1)}
              >
                <ChevronLeft className="ltr:rotate-180" aria-hidden="true" />
              </button>
            </nav>
          </footer>
        </section>
        <TowTruckQuickPreviewDrawer
          open={validPreviewId}
          order={previewOrder}
          isLoading={validPreviewId && detail.isPending && !previewOrder}
          isError={validPreviewId && (detail.isError || (!detail.isPending && !previewOrder))}
          onClose={handleClosePreview}
          onRestoreFocus={restoreQueueFocus}
          fromQueue={queueUrl}
          returnScrollY={returnContext?.url === queueUrl ? returnContext.scrollY : undefined}
          onRefresh={() => void detail.refetch()}
          isRefreshing={detail.isFetching}
        />
      </div>
      <div className="tow-ql-secondary">
        <Link to="/admin/reference?tab=routes">{t("towTruck.intercityRoutesAdmin")}</Link>
        <Link to="/admin/orders">{t("towTruck.allOrders")}</Link>
      </div>
      {workspace === "intercity" && (
        <details
          className="tow-ql-references"
          onToggle={(event) => setReferencesOpen(event.currentTarget.open)}
        >
          <summary>{t("towTruck.qBrowseReference")}</summary>
          {referencesOpen && <QueueReferences />}
        </details>
      )}
    </div>
  );
}
