/** Replaces the composer while a block is in place. The unsent draft is kept by the screen. */
import { useTranslation } from "react-i18next";
import { Ban, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BlockState } from "../lib/blockState";

interface Props {
  state: Exclude<BlockState, "none">;
  isUnblocking: boolean;
  onUnblock: () => void;
  /** Present only when the blocked-users list failed to load. */
  onRetry?: () => void;
}

export function BlockedNotice({ state, isUnblocking, onUnblock, onRetry }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3 border-t border-[var(--color-divider)] bg-[var(--color-surface-2)] p-3">
      <Ban size={18} className="shrink-0 text-[var(--color-muted)]" aria-hidden />
      <div role="status" className="min-w-0 flex-1 basis-48">
        <p className="text-sm font-semibold text-[var(--color-ink-body)]">
          {t(`chat.block.notice.${state}`)}
        </p>
        {state === "byMe" && (
          <p className="text-xs text-[var(--color-muted)]">{t("chat.block.notice.byMeHint")}</p>
        )}
      </div>
      {state === "byMe" && (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={isUnblocking}
          onClick={onUnblock}
        >
          {isUnblocking && <LoaderCircle className="animate-spin" aria-hidden />}
          {t(isUnblocking ? "chat.block.unblocking" : "chat.block.unblock")}
        </Button>
      )}
      {state === "unknown" && onRetry && (
        <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>
          <RefreshCw aria-hidden />
          {t("chat.errorRetry")}
        </Button>
      )}
    </div>
  );
}
