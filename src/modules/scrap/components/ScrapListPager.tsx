import { useTranslation } from "react-i18next";

interface Props {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}

const BUTTON =
  "rounded-[var(--radius-sm)] px-3 py-1.5 font-medium text-[var(--color-ink-body)] transition-colors hover:bg-[var(--color-surface-2)] disabled:opacity-40";

/** Back / next for a long list; same look as the dealer orders pager. */
export function ScrapListPager({ page, totalPages, onPage }: Props) {
  const { t } = useTranslation();
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-4 text-sm text-[var(--color-muted)]">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className={BUTTON}
      >
        {t("common.back")}
      </button>
      <span className="tabular-nums">
        {page} / {totalPages}
      </span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
        className={BUTTON}
      >
        {t("common.next")}
      </button>
    </div>
  );
}
