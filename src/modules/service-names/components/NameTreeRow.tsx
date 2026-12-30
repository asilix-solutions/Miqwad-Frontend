/**
 * One line of the tree. The whole line is dragged with a mouse or a long press
 * and is also where another name can be dropped. Keyboard users move through
 * the tree with the arrows (see `NameTree`) and move a name from its details.
 */
import { memo, type KeyboardEvent } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  GripVertical,
  Loader2,
  Plus,
  Tag,
  UserCheck,
} from "lucide-react";
import { cn } from "@shared/lib/utils";
import type { PickState } from "../lib/bulkRemove";
import { rowId, type NameNode } from "../lib/nameTree";
import { PickBox } from "./PickBox";

export type RowMark = "added" | "moved" | "moving";

interface Props {
  node: NameNode;
  expanded: boolean;
  selected: boolean;
  /** The one line reached with Tab; arrows move from it. */
  focusable: boolean;
  mark: RowMark | null;
  /** Set while several names are being picked: a click then picks instead of opening. */
  pick: PickState | null;
  /** Being dragged, or below the dragged name. */
  lifted: boolean;
  /** The dragged name can be dropped here. */
  receiving: boolean;
  canAdd: boolean;
  canDrag: boolean;
  onSelect: (id: number) => void;
  onToggle: (id: number) => void;
  onAddUnder: (id: number) => void;
  onKeyDown: (event: KeyboardEvent, node: NameNode) => void;
}

export const NameTreeRow = memo(function NameTreeRow({
  node,
  expanded,
  selected,
  focusable,
  mark,
  pick,
  lifted,
  receiving,
  canAdd,
  canDrag,
  onSelect,
  onToggle,
  onAddUnder,
  onKeyDown,
}: Props) {
  const { t } = useTranslation();
  const { id, name, isInUse } = node.service;
  const drag = useDraggable({ id, disabled: !canDrag });
  const drop = useDroppable({ id, disabled: !receiving });
  const isBranch = node.children.length > 0;
  const Icon = isBranch ? (expanded ? FolderOpen : Folder) : Tag;

  return (
    <div
      ref={(element) => {
        drag.setNodeRef(element);
        drop.setNodeRef(element);
      }}
      {...drag.listeners}
      id={rowId(id)}
      role="treeitem"
      aria-level={node.depth + 1}
      {...(pick === null ? { "aria-selected": selected } : { "aria-checked": pick })}
      aria-expanded={isBranch ? expanded : undefined}
      aria-label={name}
      tabIndex={focusable ? 0 : -1}
      onClick={() => onSelect(id)}
      onKeyDown={(event) => onKeyDown(event, node)}
      className={cn(
        "group relative flex min-h-12 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-transparent px-2.5 transition-colors outline-none motion-reduce:transition-none lg:min-h-11",
        "focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)] focus-visible:ring-inset",
        canDrag && "select-none",
        selected || pick === true
          ? "bg-[var(--color-navy-50)]"
          : mark
            ? "bg-[var(--color-success-50)]"
            : "hover:bg-[var(--color-surface-2)]",
        lifted && "opacity-40",
        receiving &&
          drop.isOver &&
          "border-[var(--color-brand-orange)] bg-[var(--color-brand-100)]/40",
      )}
    >
      {pick !== null && <PickBox state={pick} />}
      {canDrag && (
        <GripVertical
          aria-hidden
          className="size-4 shrink-0 cursor-grab text-[var(--color-muted-2)] group-hover:text-[var(--color-ink-secondary)]"
        />
      )}
      {Array.from({ length: node.depth }, (_, level) => (
        <span
          key={level}
          aria-hidden
          className="relative w-5 shrink-0 self-stretch before:absolute before:-inset-y-1 before:start-2.5 before:w-px before:bg-[var(--color-divider)]"
        />
      ))}
      {isBranch ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label={t(expanded ? "serviceNames.tree.collapse" : "serviceNames.tree.expand", {
            name,
          })}
          onClick={(event) => {
            event.stopPropagation();
            onToggle(id);
          }}
          className="-m-1.5 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-divider)]"
        >
          {expanded ? (
            <ChevronDown aria-hidden className="size-4" />
          ) : (
            <ChevronRight aria-hidden className="size-4 rtl:rotate-180" />
          )}
        </button>
      ) : (
        <span aria-hidden className="w-5 shrink-0" />
      )}
      <Icon
        aria-hidden
        className={cn(
          "size-4.5 shrink-0",
          selected
            ? "text-[var(--color-brand-blue)]"
            : isBranch
              ? "text-[var(--color-brand-600)]"
              : "text-[var(--color-muted)]",
        )}
      />
      <span
        className={cn(
          "min-w-0 flex-1 py-2 text-sm break-words",
          (isBranch || selected) && "font-bold",
          selected ? "text-[var(--color-brand-blue)]" : "text-[var(--color-ink-body)]",
        )}
      >
        <bdi>{name}</bdi>
      </span>

      {mark && (
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-xs font-semibold text-[var(--color-success-500)]">
          {mark === "moving" && <Loader2 aria-hidden className="size-3 animate-spin" />}
          {t(`serviceNames.tree.${mark}`)}
        </span>
      )}
      {selected && canAdd && (
        <button
          type="button"
          tabIndex={-1}
          onClick={(event) => {
            event.stopPropagation();
            onAddUnder(id);
          }}
          aria-label={t("serviceNames.tree.addUnder", { name })}
          title={t("serviceNames.tree.addUnder", { name })}
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-brand-blue)] hover:border-[var(--color-brand-blue)]"
        >
          <Plus aria-hidden className="size-4" />
        </button>
      )}
      {isBranch ? (
        <span className="shrink-0 text-xs text-[var(--color-muted)]">
          {t("serviceNames.tree.children", { count: node.children.length })}
        </span>
      ) : (
        isInUse && (
          <span
            title={t("serviceNames.tree.inUseHint")}
            className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--color-app-bg)] px-2 py-1 text-xs text-[var(--color-ink-secondary)]"
          >
            <UserCheck aria-hidden className="size-3.5" />
            <span className="max-sm:sr-only">{t("serviceNames.tree.inUse")}</span>
          </span>
        )
      )}
    </div>
  );
});
