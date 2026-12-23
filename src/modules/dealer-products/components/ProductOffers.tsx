/** Dealers holding this product now, from the admin inventory (dealers with an active rate). */
import { useTranslation } from "react-i18next";
import { Store } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useWarehouseStockQuery } from "@modules/warehouse/hooks/useWarehouseQueries";

const SHOWN = 10;

export function ProductOffers({ serviceId }: { serviceId: number }) {
  const { t } = useTranslation();
  const offers = useWarehouseStockQuery({ serviceId, pageNumber: 1, pageSize: SHOWN });
  const rows = offers.data?.items ?? [];
  const total = offers.data?.totalCount ?? 0;

  return (
    <section aria-labelledby="product-offers">
      <h3 id="product-offers" className="text-sm font-bold">
        {t("dealerProducts.offers.title")}
        {offers.data && <span className="ms-1.5 text-[var(--color-brand-blue)]">({total})</span>}
      </h3>
      <p className="mt-0.5 text-xs text-[var(--color-muted)]">{t("dealerProducts.offers.hint")}</p>

      {offers.isPending ? (
        <Skeleton className="mt-3 h-12 w-full rounded-[var(--radius-md)] bg-[var(--color-app-bg)]" />
      ) : offers.isError ? (
        <p className="mt-3 flex items-center gap-3 text-xs text-[var(--color-danger-600)]">
          {t("dealerProducts.offers.error")}
          <button
            type="button"
            onClick={() => void offers.refetch()}
            className="cursor-pointer font-semibold underline"
          >
            {t("common.retry")}
          </button>
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-3 rounded-[var(--radius-md)] bg-[var(--color-app-bg)] px-4 py-3 text-sm text-[var(--color-muted)]">
          {t("dealerProducts.offers.empty")}
        </p>
      ) : (
        <ul className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-divider)]">
          {rows.map((row) => (
            <li
              key={row.providerServiceId}
              className="flex items-center gap-2.5 border-b border-[var(--color-divider)] px-4 py-2.5 text-sm last:border-b-0"
            >
              <Store aria-hidden className="size-4 shrink-0 text-[var(--color-muted)]" />
              <bdi className="min-w-0 flex-1 truncate font-medium">
                {row.dealerName ?? t("dealerProducts.offers.unnamed")}
              </bdi>
              {!row.isActive && (
                <span className="text-xs text-[var(--color-muted)]">
                  {t("dealerProducts.offers.paused")}
                </span>
              )}
              <span className="shrink-0 text-xs text-[var(--color-muted)]">
                {t("dealerProducts.offers.quantity", { count: row.quantity })}
              </span>
            </li>
          ))}
          {total > rows.length && (
            <li className="px-4 py-2.5 text-xs text-[var(--color-muted)]">
              {t("dealerProducts.offers.more", { count: total - rows.length })}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
