/**
 * The tree itself: keyboard walking, and drag and drop onto another name or
 * onto the bar above, which makes a name a main one. A drop only asks for the
 * move; the page shows it once the server has accepted it.
 */
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragOverEvent,
} from "@dnd-kit/core";
import { useTranslation } from "react-i18next";
import { CornerRightUp, Folder, GripVertical, Tag } from "lucide-react";
import { pickStateOf } from "../lib/bulkRemove";
import { centerCardOnPointer, DRAG_CARD_WIDTH } from "../lib/dragCard";
import { cn } from "@shared/lib/utils";
import {
  canMoveUnder,
  isWithin,
  rowId,
  visibleNodes,
  type NameNode,
  type NameTree as Tree,
} from "../lib/nameTree";
import { NameTreeRow, type RowMark } from "./NameTreeRow";

const ROOT = "root";
/** Resting on a closed branch this long opens it, so its children can be reached mid-drag. */
const OPEN_AFTER_MS = 600;

function RootDrop({ dragged }: { dragged: NameNode | null }) {
  const { t } = useTranslation();
  const active = dragged !== null && canMoveUnder(dragged, null);
  const { setNodeRef, isOver } = useDroppable({ id: ROOT, disabled: !active });
  // Always takes its space: appearing mid-drag would shift the rows under the pointer.
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "mx-3 mb-1.5 flex h-10 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-dashed px-3 text-xs transition-colors",
        !active && "border-transparent text-[var(--color-muted)]",
        active &&
          !isOver &&
          "border-[var(--color-ink-secondary)] font-semibold text-[var(--color-ink-secondary)]",
        active &&
          isOver &&
          "border-[var(--color-brand-orange)] bg-[var(--color-brand-100)]/40 font-bold text-[var(--color-brand-700)]",
      )}
    >
      {active && <CornerRightUp aria-hidden className="size-4 shrink-0" />}
      <span className="truncate">
        {t(
          active
            ? "serviceNames.drag.toRoot"
            : dragged
              ? "serviceNames.drag.chooseParent"
              : "serviceNames.drag.hint",
        )}
      </span>
    </div>
  );
}

interface Props {
  tree: Tree;
  label: string;
  expanded: ReadonlySet<number>;
  selectedId: number | null;
  marked: { ids: readonly number[]; mark: RowMark } | null;
  /** Set while several names are being picked; `onSelect` then picks. */
  picked: ReadonlySet<number> | null;
  canAdd: boolean;
  canDrag: boolean;
  onSelect: (id: number) => void;
  onExpand: (id: number, open: boolean) => void;
  onAddUnder: (id: number) => void;
  onMove: (node: NameNode, parent: NameNode | null) => void;
}

export function NameTree({
  tree,
  label,
  expanded,
  selectedId,
  marked,
  picked,
  canAdd,
  canDrag,
  onSelect,
  onExpand,
  onAddUnder,
  onMove,
}: Props) {
  const { t, i18n } = useTranslation();
  const rows = useMemo(() => visibleNodes(tree.roots, expanded), [tree, expanded]);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | typeof ROOT | null>(null);
  const [focusedId, setFocusedId] = useState<number | null>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );

  const dragged = (draggedId !== null && tree.byId.get(draggedId)) || null;
  const over = typeof overId === "number" ? tree.byId.get(overId) : undefined;
  const isShown = (id: number | null) => rows.some((row) => row.service.id === id);
  const tabStop = isShown(focusedId)
    ? focusedId
    : isShown(selectedId)
      ? selectedId
      : rows[0]?.service.id;

  const endDrag = () => {
    window.clearTimeout(openTimer.current);
    setDraggedId(null);
    setOverId(null);
  };

  const onDragOver = ({ over: target }: DragOverEvent) => {
    window.clearTimeout(openTimer.current);
    const id = target?.id as number | typeof ROOT | undefined;
    setOverId(id ?? null);
    const node = typeof id === "number" ? tree.byId.get(id) : undefined;
    if (node && node.children.length > 0 && !expanded.has(node.service.id)) {
      openTimer.current = window.setTimeout(() => onExpand(node.service.id, true), OPEN_AFTER_MS);
    }
  };

  const onDrop = () => {
    if (dragged && overId === ROOT) onMove(dragged, null);
    else if (dragged && over) onMove(dragged, over);
    endDrag();
  };

  const focusRow = (id: number | undefined) => {
    if (id === undefined) return;
    setFocusedId(id);
    document.getElementById(rowId(id))?.focus();
  };

  const targetName = (id: unknown) =>
    id === ROOT
      ? t("serviceNames.drag.rootTarget")
      : (tree.byId.get(id as number)?.service.name ?? "");
  const announce = (key: "start" | "cancel", id: unknown) =>
    t(`serviceNames.drag.${key}`, { name: targetName(id) });
  const announceTarget = (key: "over" | "drop", id: unknown, target: unknown) =>
    target === undefined
      ? t("serviceNames.drag.outside", { name: targetName(id) })
      : t(`serviceNames.drag.${key}`, { name: targetName(id), target: targetName(target) });

  const onKeyDown = (event: KeyboardEvent, node: NameNode) => {
    // Keys pressed on the buttons inside the row belong to them.
    if (event.target !== event.currentTarget) return;
    const id = node.service.id;
    const index = rows.indexOf(node);
    const isBranch = node.children.length > 0;
    const inward = i18n.dir() === "rtl" ? "ArrowLeft" : "ArrowRight";
    const outward = i18n.dir() === "rtl" ? "ArrowRight" : "ArrowLeft";
    if (event.key === "ArrowDown") focusRow(rows[index + 1]?.service.id);
    else if (event.key === "ArrowUp") focusRow(rows[index - 1]?.service.id);
    else if (event.key === "Home") focusRow(rows[0]?.service.id);
    else if (event.key === "End") focusRow(rows.at(-1)?.service.id);
    else if (event.key === "Enter" || event.key === " ") onSelect(id);
    else if (event.key === inward && isBranch) {
      if (expanded.has(id)) focusRow(node.children[0].service.id);
      else onExpand(id, true);
    } else if (event.key === outward) {
      if (isBranch && expanded.has(id)) onExpand(id, false);
      else focusRow(node.parent?.service.id);
    } else return;
    event.preventDefault();
  };

  return (
    <DndContext
      sensors={sensors}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => announce("start", active.id),
          onDragOver: ({ active, over: target }) => announceTarget("over", active.id, target?.id),
          onDragEnd: ({ active, over: target }) => announceTarget("drop", active.id, target?.id),
          onDragCancel: ({ active }) => announce("cancel", active.id),
        },
        // Dragging is for a mouse or finger; the keyboard way is «نقل» in the details.
        screenReaderInstructions: { draggable: "" },
      }}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => setDraggedId(active.id as number)}
      onDragOver={onDragOver}
      onDragEnd={onDrop}
      onDragCancel={endDrag}
    >
      {canDrag && <RootDrop dragged={dragged} />}
      <div
        role="tree"
        aria-label={label}
        aria-multiselectable={picked !== null || undefined}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3"
      >
        {rows.map((node) => {
          const id = node.service.id;
          return (
            <NameTreeRow
              key={id}
              node={node}
              expanded={expanded.has(id)}
              selected={id === selectedId}
              focusable={id === tabStop}
              mark={marked?.ids.includes(id) ? marked.mark : null}
              pick={picked && pickStateOf(node, picked)}
              lifted={dragged !== null && isWithin(node, dragged)}
              receiving={dragged !== null && canMoveUnder(dragged, node)}
              canAdd={canAdd}
              canDrag={canDrag}
              onSelect={(target) => {
                setFocusedId(target);
                onSelect(target);
              }}
              onToggle={(target) => onExpand(target, !expanded.has(target))}
              onAddUnder={onAddUnder}
              onKeyDown={onKeyDown}
            />
          );
        })}
      </div>
      <DragOverlay
        dropAnimation={null}
        modifiers={[centerCardOnPointer]}
        style={{ width: DRAG_CARD_WIDTH }}
      >
        {dragged && (
          <div className="flex min-h-11 cursor-grabbing items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-brand-orange)] bg-[var(--color-surface)] px-3 py-2 shadow-[var(--shadow-3)]">
            <GripVertical aria-hidden className="size-4 shrink-0 text-[var(--color-muted-2)]" />
            {dragged.children.length > 0 ? (
              <Folder aria-hidden className="size-4 shrink-0 text-[var(--color-brand-600)]" />
            ) : (
              <Tag aria-hidden className="size-4 shrink-0 text-[var(--color-brand-600)]" />
            )}
            <span className="min-w-0 flex-1 truncate text-sm font-bold">
              <bdi>{dragged.service.name}</bdi>
            </span>
            {(over || overId === ROOT) && (
              <span className="max-w-[45%] shrink-0 truncate text-xs text-[var(--color-brand-700)]">
                {t("serviceNames.drag.target", {
                  name: over?.service.name ?? t("serviceNames.drag.rootTarget"),
                })}
              </span>
            )}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
