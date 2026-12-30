/** Above the names while several are being picked: pick all, how many, and delete. */
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PickState } from "../lib/bulkRemove";
import { PickBox } from "./PickBox";

interface Props {
  count: number;
  all: PickState;
  /** Nothing is listed, so there is nothing to pick. */
  disabled: boolean;
  onToggleAll: () => void;
  onRemove: () => void;
}

export function PickBar({ count, all, disabled, onToggleAll, onRemove }: Props) {
  const { t } = useTranslation();
  return (
    <div className="mx-3 mb-1.5 flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 rounded-[var(--radius-sm)] bg-[var(--color-navy-50)] px-2.5 py-1.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={all}
        disabled={disabled}
        onClick={onToggleAll}
        className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-bold disabled:cursor-default disabled:opacity-50"
      >
        <PickBox state={all} />
        {t("serviceNames.pick.all")}
      </button>
      <p role="status" className="min-w-0 flex-1 text-xs text-[var(--color-ink-secondary)]">
        {count === 0 ? t("serviceNames.pick.hint") : t("serviceNames.pick.count", { count })}
      </p>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        disabled={count === 0}
        onClick={onRemove}
      >
        <Trash2 aria-hidden />
        {t("serviceNames.pick.remove")}
      </Button>
    </div>
  );
}
