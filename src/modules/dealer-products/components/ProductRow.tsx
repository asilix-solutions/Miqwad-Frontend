/**
 * One product name in a column. The whole row can be dragged with a mouse or a
 * long press; the grip is what a keyboard user picks it up with. The checkbox,
 * the name (details) and the arrow (move) stay ordinary controls.
 */
import { memo } from "react";
import { useDraggable } from "@dnd-kit/core";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, GripVertical } from "lucide-react";
import { cn } from "@shared/lib/utils";
import type { Service } from "@modules/services/service.types";
import type { ProductScope } from "../lib/productBoard";

function ProductText({ product }: { product: Service }) {
  const { t } = useTranslation();
  const categories = product.categories
    .map((category) => category.name)
    .filter(Boolean)
    .join(t("dealerProducts.listSeparator"));
  return (
    <>
      <span className="block text-sm font-semibold break-words text-[var(--color-ink-body)] group-hover:underline">
        <bdi>{product.name}</bdi>
      </span>
      <span className="mt-0.5 block truncate text-xs text-[var(--color-muted)]">
        {categories || t("dealerProducts.row.noCategory")}
      </span>
    </>
  );
}

interface Props {
  product: Service;
  scope: ProductScope;
  selected: boolean;
  /** Just moved or added: tinted so the eye finds where it landed. */
  highlighted: boolean;
  /** Part of the group being dragged right now. */
  lifted: boolean;
  canMove: boolean;
  canDrag: boolean;
  onToggle: (id: number) => void;
  onOpen: (id: number) => void;
  onMove: (product: Service) => void;
}

export const ProductRow = memo(function ProductRow({
  product,
  scope,
  selected,
  highlighted,
  lifted,
  canMove,
  canDrag,
  onToggle,
  onOpen,
  onMove,
}: Props) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef } = useDraggable({
    id: product.id,
    disabled: !canDrag,
  });
  const name = product.name;
  // General sits first (right in Arabic), so moving to dealers points to the inline end.
  const Arrow = scope === "general" ? ArrowRight : ArrowLeft;

  return (
    <li
      ref={setNodeRef}
      {...listeners}
      className={cn(
        "flex min-h-16 items-center gap-3 border-b border-[var(--color-divider)] px-3 py-2 last:border-b-0 sm:px-4",
        "transition-colors motion-reduce:transition-none",
        canDrag && "cursor-grab select-none",
        selected || highlighted
          ? "bg-[var(--color-brand-100)]/30"
          : "hover:bg-[var(--color-surface-2)]",
        lifted && "opacity-40",
      )}
    >
      {canDrag && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          aria-label={t("dealerProducts.row.drag", { name })}
          className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-[var(--color-muted-2)] hover:text-[var(--color-ink-secondary)]"
        >
          <GripVertical aria-hidden className="size-4" />
        </button>
      )}
      {canMove && (
        <label className="-m-2 flex shrink-0 cursor-pointer p-2">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggle(product.id)}
            aria-label={t("dealerProducts.row.select", { name })}
            className="size-[18px] cursor-pointer accent-[var(--color-brand-orange)]"
          />
        </label>
      )}
      <button
        type="button"
        onClick={() => onOpen(product.id)}
        aria-label={t("dealerProducts.row.open", { name })}
        className="group min-w-0 flex-1 cursor-pointer py-1 text-start"
      >
        <ProductText product={product} />
      </button>
      {canMove && (
        <button
          type="button"
          onClick={() => onMove(product)}
          aria-label={t(
            scope === "general" ? "dealerProducts.row.toDealer" : "dealerProducts.row.toGeneral",
            { name },
          )}
          title={t(
            scope === "general"
              ? "dealerProducts.bulk.toDealerShort"
              : "dealerProducts.bulk.toGeneralShort",
          )}
          className={cn(
            "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-divider)] bg-[var(--color-surface)] transition-colors",
            scope === "general"
              ? "text-[var(--color-brand-600)] hover:border-[var(--color-brand-orange)] hover:bg-[var(--color-brand-50)]"
              : "text-[var(--color-brand-blue)] hover:border-[var(--color-brand-blue)] hover:bg-[var(--color-navy-50)]",
          )}
        >
          <Arrow aria-hidden className="size-4 rtl:rotate-180" />
        </button>
      )}
    </li>
  );
});

/** What follows the pointer: the picked product, plus how many travel with it. */
export function ProductDragCard({ product, count }: { product: Service; count: number }) {
  return (
    <div className="relative rotate-1 cursor-grabbing motion-reduce:rotate-0">
      {count > 1 && (
        <span
          aria-hidden
          className="absolute inset-x-2 -bottom-1.5 h-6 rounded-[var(--radius-md)] border border-[var(--color-brand-300)] bg-[var(--color-surface)]"
        />
      )}
      <div className="relative flex min-h-16 items-center gap-3 rounded-[var(--radius-md)] border-2 border-[var(--color-brand-orange)] bg-[var(--color-surface)] px-4 py-2 shadow-[var(--shadow-3)]">
        <GripVertical aria-hidden className="size-4 shrink-0 text-[var(--color-muted-2)]" />
        <div className="min-w-0 flex-1">
          <ProductText product={product} />
        </div>
        {count > 1 && (
          <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-brand-orange)] px-2 text-sm font-bold text-white">
            {count}
          </span>
        )}
      </div>
    </div>
  );
}
