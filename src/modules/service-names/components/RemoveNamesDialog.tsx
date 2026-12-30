/**
 * Deletes the picked names. It first re-reads the list and says which names will
 * go and which stay and why; names that cannot be deleted never block the rest.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@shared/components/ui/toastContext";
import { AppError } from "@shared/types/api";
import { useRemovalPlanQuery, useRemoveNamesMutation } from "../hooks/useServiceNames";
import type { RemovalOutcome } from "../lib/bulkRemove";
import { resolveNameError } from "../lib/nameForm";
import type { NameNode } from "../lib/nameTree";
import type { NameType } from "../lib/nameTypes";
import { RemoveDialogFrame } from "./RemoveDialogFrame";

function NameList({ title, items }: { title: string; items: { node: NameNode; note?: string }[] }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold">{title}</h3>
      <ul className="max-h-48 divide-y divide-[var(--color-divider)] overflow-y-auto rounded-[var(--radius-sm)] bg-[var(--color-app-bg)] px-4">
        {items.map(({ node, note }) => (
          <li
            key={node.service.id}
            className="flex min-h-10 flex-wrap items-center gap-x-3 py-2 text-sm"
          >
            <bdi className="min-w-0 flex-1 break-words">{node.service.name}</bdi>
            {note && <span className="text-xs text-[var(--color-muted)]">{note}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

interface Props {
  ids: readonly number[];
  type: NameType;
  onClose: () => void;
  /** Everything that could be deleted was. */
  onRemoved: () => void;
}

export function RemoveNamesDialog({ ids, type, onClose, onRemoved }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const check = useRemovalPlanQuery(ids, type);
  const remove = useRemoveNamesMutation();
  const [done, setDone] = useState(0);
  const [outcome, setOutcome] = useState<RemovalOutcome | null>(null);

  const plan = check.isFetching ? undefined : check.data;
  const removable = plan?.removable ?? [];
  const kept = plan?.kept ?? [];
  const blocked = outcome !== null || (plan !== undefined && removable.length === 0);
  const failedCheck = check.isError && !check.isFetching;

  const confirm = async () => {
    setDone(0);
    const result = await remove.mutateAsync({ nodes: removable, onProgress: setDone });
    if (result.failed.length > 0) return setOutcome(result);
    toast.success(t("serviceNames.removeMany.done", { count: result.removedIds.length }));
    onRemoved();
  };

  const failureNote = (error: unknown) => {
    if (error instanceof AppError && error.status === 409) {
      return t("serviceNames.removeMany.reasons.refused");
    }
    const { messages, fallbackKey } = resolveNameError(error);
    return messages[0] ?? t(fallbackKey);
  };

  const notRemoved = outcome && [
    ...outcome.failed.map(({ node, error }) => ({ node, note: failureNote(error) })),
    ...outcome.skipped.map((node) => ({
      node,
      note: t("serviceNames.removeMany.reasons.branches"),
    })),
  ];

  const [title, description] = outcome
    ? [
        t("serviceNames.removeMany.partialTitle"),
        t("serviceNames.removeMany.partial", {
          removed: outcome.removedIds.length,
          total: removable.length,
        }),
      ]
    : blocked
      ? [
          t("serviceNames.removeMany.blockedTitle"),
          t(
            kept.length > 0
              ? "serviceNames.remove.blockedDescription"
              : "serviceNames.removeMany.gone",
          ),
        ]
      : [
          t("serviceNames.removeMany.title", { count: plan ? removable.length : ids.length }),
          t("serviceNames.removeMany.description"),
        ];

  return (
    <RemoveDialogFrame
      title={title}
      description={description}
      blocked={blocked}
      busy={remove.isPending}
      onClose={onClose}
      actions={
        blocked ? (
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("serviceNames.remove.understood")}
          </Button>
        ) : (
          <>
            {failedCheck ? (
              <Button type="button" variant="secondary" onClick={() => void check.refetch()}>
                {t("common.retry")}
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                loading={remove.isPending}
                disabled={!plan}
                onClick={() => void confirm()}
              >
                {plan
                  ? t("serviceNames.removeMany.confirm", { count: removable.length })
                  : t("serviceNames.details.remove")}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose} disabled={remove.isPending}>
              {t("serviceNames.remove.cancel")}
            </Button>
          </>
        )
      }
    >
      {check.isFetching && (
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
      {remove.isPending && (
        <p role="status" className="text-sm font-semibold">
          {t("serviceNames.removeMany.progress", { done, total: removable.length })}
        </p>
      )}
      {notRemoved ? (
        <NameList
          title={t("serviceNames.removeMany.failed", { number: notRemoved.length })}
          items={notRemoved}
        />
      ) : (
        !failedCheck && (
          <>
            {removable.length > 0 && (
              <NameList
                title={t("serviceNames.removeMany.going", { number: removable.length })}
                items={removable.map((node) => ({ node }))}
              />
            )}
            {kept.length > 0 && (
              <NameList
                title={t("serviceNames.removeMany.staying", { number: kept.length })}
                items={kept.map(({ node, reason }) => ({
                  node,
                  note: t(`serviceNames.removeMany.reasons.${reason}`),
                }))}
              />
            )}
          </>
        )
      )}
    </RemoveDialogFrame>
  );
}
