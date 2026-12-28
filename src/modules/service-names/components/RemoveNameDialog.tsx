/**
 * Deletes a name, or explains why it cannot be deleted. The answer comes from
 * the server (`canDelete`), re-read each time the dialog opens.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Folder, Loader2, Trash2, TriangleAlert, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useReturnFocus } from "@modules/dealer-products/hooks/useReturnFocus";
import { ProviderServiceSaveErrorBanner } from "@shared/provider-services/components/ProviderServiceSaveErrorBanner";
import type { ProviderServiceSaveError } from "@shared/provider-services/lib/saveError";
import { useToast } from "@shared/components/ui/toastContext";
import { cn } from "@shared/lib/utils";
import { useNameDetailsQuery, useRemoveNameMutation } from "../hooks/useServiceNames";
import { resolveNameError } from "../lib/nameForm";
import type { NameNode } from "../lib/nameTree";
import { PAGE_HEADING_ID } from "./NameDialogShell";

function Reason({
  icon,
  text,
  note,
  action,
  onAction,
}: {
  icon: ReactNode;
  text: string;
  note?: string;
  action?: string;
  onAction: () => void;
}) {
  return (
    <li className="flex min-h-12 items-center gap-2.5 rounded-[var(--radius-sm)] bg-[var(--color-app-bg)] px-4 py-2 text-sm">
      {icon}
      <span className="min-w-0 flex-1">
        {text}
        {note && <span className="block text-xs text-[var(--color-muted)]">{note}</span>}
      </span>
      {action && (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 cursor-pointer py-1 text-sm font-bold text-[var(--color-brand-blue)] hover:underline"
        >
          {action}
        </button>
      )}
    </li>
  );
}

interface Props {
  node: NameNode;
  onClose: () => void;
  onShowChildren: () => void;
  onShowUsers: () => void;
  onRemoved: () => void;
}

export function RemoveNameDialog({ node, onClose, onShowChildren, onShowUsers, onRemoved }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const returnFocus = useReturnFocus(PAGE_HEADING_ID);
  const { id, name } = node.service;
  const { data, isError, isFetching, refetch } = useNameDetailsQuery(id);
  const remove = useRemoveNameMutation();
  const [error, setError] = useState<ProviderServiceSaveError | null>(null);

  // Someone may have started using the name since its details were loaded.
  useEffect(() => void refetch(), [refetch]);

  const checking = isFetching && !remove.isPending;
  const blocked = !checking && data?.canDelete === false;
  const failedCheck = !checking && !remove.isPending && isError;
  const Icon = blocked ? TriangleAlert : Trash2;

  const confirm = async () => {
    setError(null);
    try {
      await remove.mutateAsync(id);
      toast.success(t("serviceNames.remove.done", { name }));
      onRemoved();
    } catch (failure) {
      setError({ ...resolveNameError(failure), titleKey: "serviceNames.remove.failed" });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !remove.isPending && onClose()}>
      <DialogContent
        dir={i18n.dir()}
        showCloseButton={false}
        onCloseAutoFocus={returnFocus}
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-[var(--radius-xl)] border-[var(--color-divider)] bg-[var(--color-surface)] p-0 sm:max-w-[500px]"
      >
        <div className="min-h-0 space-y-4 overflow-y-auto p-6">
          <span
            className={cn(
              "flex size-12 items-center justify-center rounded-[var(--radius-sm)]",
              blocked
                ? "bg-[var(--color-warning-50)] text-[var(--color-warning-500)]"
                : "bg-[var(--color-danger-50)] text-[var(--color-danger-500)]",
            )}
          >
            <Icon aria-hidden className="size-5.5" />
          </span>
          <DialogHeader className="text-start sm:text-start">
            <DialogTitle className="leading-snug font-bold break-words">
              {t(blocked ? "serviceNames.remove.blockedTitle" : "serviceNames.remove.title", {
                name,
              })}
            </DialogTitle>
            <DialogDescription>
              {t(
                blocked
                  ? "serviceNames.remove.blockedDescription"
                  : "serviceNames.remove.description",
              )}
            </DialogDescription>
          </DialogHeader>
          {error && !blocked && <ProviderServiceSaveErrorBanner error={error} />}
          {checking && (
            <p role="status" className="flex items-center gap-2 text-sm text-[var(--color-muted)]">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              {t("serviceNames.remove.checking")}
            </p>
          )}
          {failedCheck && (
            <p role="alert" className="text-sm text-[var(--color-danger-600)]">
              {t("serviceNames.remove.checkFailed")}
            </p>
          )}
          {blocked && data && (
            <ul className="space-y-2.5">
              {data.childrenCount > 0 && (
                <Reason
                  icon={<Folder aria-hidden className="size-4.5 shrink-0" />}
                  text={t("serviceNames.remove.children", { number: data.childrenCount })}
                  note={
                    data.childrenCount > node.children.length
                      ? t("serviceNames.remove.hiddenChildren")
                      : undefined
                  }
                  action={
                    node.children.length > 0 ? t("serviceNames.remove.showChildren") : undefined
                  }
                  onAction={onShowChildren}
                />
              )}
              {(data.users.length > 0 || data.offersCount > 0) && (
                <Reason
                  icon={<Users aria-hidden className="size-4.5 shrink-0" />}
                  text={t("serviceNames.remove.users", {
                    number: data.users.length || data.offersCount,
                  })}
                  action={data.users.length > 0 ? t("serviceNames.remove.showUsers") : undefined}
                  onAction={onShowUsers}
                />
              )}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap gap-3 border-t border-[var(--color-divider)] bg-[var(--color-surface-2)] px-6 py-4">
          {blocked ? (
            <Button type="button" variant="secondary" onClick={onClose}>
              {t("serviceNames.remove.understood")}
            </Button>
          ) : (
            <>
              {failedCheck ? (
                <Button type="button" variant="secondary" onClick={() => void refetch()}>
                  {t("common.retry")}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="destructive"
                  loading={remove.isPending}
                  disabled={checking}
                  onClick={() => void confirm()}
                >
                  {t("serviceNames.remove.confirm")}
                </Button>
              )}
              <Button type="button" variant="outline" onClick={onClose} disabled={remove.isPending}>
                {t("serviceNames.remove.cancel")}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
