/** The selected name: its place, parent and branches, and the providers using it. */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Folder, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@shared/lib/utils";
import { useNameDetailsQuery } from "../hooks/useServiceNames";
import { ancestorsOf, type NameNode } from "../lib/nameTree";
import type { NameType } from "../lib/nameTypes";
import { NamePath } from "./NamePath";
import { NameUserList } from "./NameUsers";

const USERS_SHOWN = 4;

/** One box of the small family picture, joined to the line of the level above it. */
function FamilyBox({
  level,
  last = true,
  children,
}: {
  level: number;
  /** False keeps the line going down to the next box of the same level. */
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <li
      style={
        {
          paddingInlineStart: level * 22,
          "--line": `${level * 22 - 12}px`,
        } as CSSProperties
      }
      className={cn(
        "relative",
        level > 0 &&
          "before:absolute before:start-[var(--line)] before:-top-1.5 before:bottom-1/2 before:w-3 before:rounded-es-md before:border-s before:border-b before:border-[var(--color-muted-2)]/60",
        !last &&
          "after:absolute after:start-[var(--line)] after:-top-1.5 after:bottom-0 after:border-s after:border-[var(--color-muted-2)]/60",
      )}
    >
      {children}
    </li>
  );
}

const boxClass =
  "flex min-h-10 w-full items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-1.5 text-start text-sm";

function RelativeButton({
  node,
  note,
  onSelect,
}: {
  node: NameNode;
  note?: string;
  onSelect: (id: number) => void;
}) {
  const Icon = node.children.length > 0 ? Folder : Tag;
  return (
    <button
      type="button"
      onClick={() => onSelect(node.service.id)}
      className={cn(
        boxClass,
        "cursor-pointer border-[var(--color-divider)] hover:bg-[var(--color-surface-2)]",
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0 text-[var(--color-muted)]" />
      <span className="min-w-0 flex-1 break-words">
        <bdi>{node.service.name}</bdi>
      </span>
      {note && <span className="shrink-0 text-xs text-[var(--color-muted)]">{note}</span>}
      <ChevronRight
        aria-hidden
        className="size-3.5 shrink-0 text-[var(--color-muted-2)] rtl:rotate-180"
      />
    </button>
  );
}

interface Props {
  node: NameNode;
  type: NameType;
  /** On small screens the details replace the tree, so focus follows them. */
  takesFocus: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canRemove: boolean;
  onSelect: (id: number) => void;
  onEdit: () => void;
  onMove: () => void;
  onRemove: () => void;
  onAddUnder: () => void;
  onShowUsers: () => void;
}

export function NameDetails({
  node,
  type,
  takesFocus,
  canAdd,
  canEdit,
  canRemove,
  onSelect,
  onEdit,
  onMove,
  onRemove,
  onAddUnder,
  onShowUsers,
}: Props) {
  const { t } = useTranslation();
  const { service, parent, children } = node;
  const details = useNameDetailsQuery(service.id);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takesFocus) heading.current?.focus();
  }, [takesFocus]);
  const users = details.data?.users ?? [];
  const level = parent ? 1 : 0;
  const Icon = children.length > 0 ? Folder : Tag;
  const iconButton =
    "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--color-divider)] hover:bg-[var(--color-surface-2)]";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-5">
      <NamePath
        steps={[
          t(`serviceNames.types.${type}`),
          ...ancestorsOf(node).map((ancestor) => ancestor.service.name),
        ]}
        className="text-xs"
      />
      <div className="mt-3 flex items-start gap-2">
        <h2
          ref={heading}
          tabIndex={-1}
          className="min-w-0 flex-1 text-xl leading-snug font-bold break-words outline-none"
        >
          <bdi>{service.name}</bdi>
        </h2>
        {canEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={t("serviceNames.details.edit")}
            title={t("serviceNames.details.edit")}
            className={iconButton}
          >
            <Pencil aria-hidden className="size-4" />
          </button>
        )}
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("serviceNames.details.remove")}
            title={t("serviceNames.details.remove")}
            className={cn(iconButton, "text-[var(--color-danger-500)]")}
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        )}
      </div>
      <p className="mt-3 inline-block max-w-full rounded-[var(--radius-sm)] bg-[var(--color-app-bg)] px-3 py-1.5 text-xs text-[var(--color-ink-secondary)]">
        {service.categories.length > 0
          ? t("serviceNames.details.category", {
              names: service.categories
                .map((category) => category.name)
                .join(t("serviceNames.details.categorySeparator")),
            })
          : t("serviceNames.details.noCategory")}
      </p>

      <section
        aria-labelledby="service-name-place"
        className="mt-4 border-t border-[var(--color-divider)] pt-4"
      >
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h3 id="service-name-place" className="text-sm font-bold">
            {t("serviceNames.details.place")}
          </h3>
          {canEdit && (
            <button
              type="button"
              onClick={onMove}
              className="-my-2 cursor-pointer rounded-[var(--radius-xs)] px-2 py-2 text-sm font-bold text-[var(--color-brand-blue)] hover:underline"
            >
              {t("serviceNames.details.move")}
            </button>
          )}
        </div>
        <ul className="space-y-1.5">
          {parent && (
            <FamilyBox level={0}>
              <RelativeButton
                node={parent}
                note={t("serviceNames.details.parent")}
                onSelect={onSelect}
              />
            </FamilyBox>
          )}
          <FamilyBox level={level}>
            <div
              className={cn(
                boxClass,
                "border-[var(--color-brand-300)] bg-[var(--color-brand-100)]/40 font-bold text-[var(--color-brand-700)]",
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 break-words">
                <bdi>{service.name}</bdi>
              </span>
              <span className="shrink-0 text-xs font-normal text-[var(--color-ink-secondary)]">
                {parent || children.length > 0
                  ? t("serviceNames.tree.children", { count: children.length })
                  : t("serviceNames.details.root")}
              </span>
            </div>
          </FamilyBox>
          {children.map((child, index) => (
            <FamilyBox
              key={child.service.id}
              level={level + 1}
              last={!canAdd && index === children.length - 1}
            >
              <RelativeButton node={child} onSelect={onSelect} />
            </FamilyBox>
          ))}
          {canAdd && (
            <FamilyBox level={level + 1}>
              <button
                type="button"
                onClick={onAddUnder}
                className={cn(
                  boxClass,
                  "cursor-pointer border-dashed border-[var(--color-muted-2)] text-[var(--color-ink-secondary)] hover:bg-[var(--color-surface-2)]",
                )}
              >
                <Plus aria-hidden className="size-4 shrink-0" />
                {t("serviceNames.details.addChild")}
              </button>
            </FamilyBox>
          )}
        </ul>
      </section>

      <section
        aria-labelledby="service-name-users"
        className="mt-4 border-t border-[var(--color-divider)] pt-4"
      >
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <h3 id="service-name-users" className="text-sm font-bold">
            {t(`serviceNames.users.title.${type}`)}
          </h3>
          {users.length > 0 && (
            <span className="shrink-0 text-sm font-bold text-[var(--color-brand-700)]">
              {t(`serviceNames.users.${type}`, { count: users.length })}
            </span>
          )}
        </div>
        {details.isPending ? (
          <div className="space-y-2" aria-busy="true">
            {[0, 1].map((line) => (
              <Skeleton
                key={line}
                className="h-11 rounded-[var(--radius-sm)] bg-[var(--color-app-bg)]"
              />
            ))}
          </div>
        ) : details.isError && !details.data ? (
          <p
            role="alert"
            className="flex flex-wrap items-center gap-3 py-2 text-xs text-[var(--color-danger-600)]"
          >
            {t("serviceNames.details.error")}
            <button
              type="button"
              onClick={() => void details.refetch()}
              className="cursor-pointer font-semibold underline"
            >
              {t("common.retry")}
            </button>
          </p>
        ) : users.length === 0 ? (
          <p className="rounded-[var(--radius-sm)] bg-[var(--color-app-bg)] px-4 py-3 text-sm text-[var(--color-muted)]">
            {t(`serviceNames.users.none.${type}`)}
          </p>
        ) : (
          <>
            <NameUserList users={users.slice(0, USERS_SHOWN)} />
            {users.length > USERS_SHOWN && (
              <button
                type="button"
                onClick={onShowUsers}
                className="mt-1.5 h-10 w-full cursor-pointer rounded-[var(--radius-sm)] bg-[var(--color-app-bg)] text-sm font-bold text-[var(--color-brand-blue)] hover:bg-[var(--color-navy-50)]"
              >
                {t("serviceNames.details.showAll", { count: users.length })}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
