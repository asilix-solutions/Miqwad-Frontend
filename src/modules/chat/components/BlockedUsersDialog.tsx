/** The people I blocked, with an inline unblock. */
import { useTranslation } from "react-i18next";
import { LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProviderDialog, ProviderEmptyState, ProviderSkeleton } from "@shared/provider-ui";
import { formatDate } from "@shared/lib/formatDate";
import type { BlockedUser } from "../types";

interface Props {
  users: BlockedUser[] | undefined;
  isError: boolean;
  /** The user whose block is being changed right now, if any. */
  pendingUserId: number | null;
  onUnblock: (user: BlockedUser) => void;
  onRetry: () => void;
  onClose: () => void;
}

export function BlockedUsersDialog({
  users,
  isError,
  pendingUserId,
  onUnblock,
  onRetry,
  onClose,
}: Props) {
  const { t, i18n } = useTranslation();
  return (
    <ProviderDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("chat.block.listTitle")}
      description={t("chat.block.listDescription")}
      size="sm"
      blurBackdrop
    >
      {isError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <p className="text-sm">{t("chat.block.listFailed")}</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>
            <RefreshCw aria-hidden />
            {t("chat.errorRetry")}
          </Button>
        </div>
      )}
      {!users ? (
        !isError && (
          <div className="space-y-3" aria-busy="true">
            <ProviderSkeleton variant="block" height={52} />
            <ProviderSkeleton variant="block" height={52} />
          </div>
        )
      ) : users.length === 0 ? (
        <ProviderEmptyState
          icon={<ShieldCheck className="h-8 w-8" aria-hidden />}
          title={t("chat.block.listEmptyTitle")}
          description={t("chat.block.listEmptyDescription")}
          className="py-6"
        />
      ) : (
        <ul className="divide-y divide-[var(--color-divider)]">
          {users.map((user) => {
            const name = user.name || t("chat.media.unknownPeer");
            const isPending = pendingUserId === user.userId;
            return (
              <li key={user.userId} className="flex min-w-0 items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--color-ink-body)]">
                    <bdi>{name}</bdi>
                  </p>
                  {user.blockedAt && (
                    <p className="text-xs text-[var(--color-muted)]">
                      {t("chat.block.blockedOn", {
                        date: formatDate(user.blockedAt, i18n.language),
                      })}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={pendingUserId !== null}
                  aria-label={t("chat.block.unblockNamed", { name })}
                  onClick={() => onUnblock(user)}
                >
                  {isPending && <LoaderCircle className="animate-spin" aria-hidden />}
                  {t(isPending ? "chat.block.unblocking" : "chat.block.unblock")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </ProviderDialog>
  );
}
