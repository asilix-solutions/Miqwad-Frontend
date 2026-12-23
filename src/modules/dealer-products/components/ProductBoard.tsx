/**
 * The two facing columns with drag and drop between them. A drop only asks for
 * the move: nothing changes until it is confirmed and the server accepts it.
 */
import { useMemo, useState, type ReactNode } from "react";
import {
  defaultDropAnimation,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useTranslation } from "react-i18next";
import type { Service } from "@modules/services/service.types";
import {
  centerCardOnPointer,
  columnUnderPointer,
  DRAG_CARD_WIDTH,
  jumpBetweenColumns,
} from "../lib/dragSettings";
import {
  otherScope,
  productsToMove,
  PRODUCT_SCOPES,
  scopeOf,
  type ProductBoard as Board,
  type ProductScope,
} from "../lib/productBoard";
import { ProductDragCard } from "./ProductRow";

interface Props {
  board: Board;
  selected: ReadonlySet<number>;
  onDrop: (products: Service[], target: ProductScope) => void;
  children: (drag: { from: ProductScope | null; lifted: ReadonlySet<number> }) => ReactNode;
}

const NONE: ReadonlySet<number> = new Set();

export function ProductBoard({ board, selected, onDrop, children }: Props) {
  const { t } = useTranslation();
  const [carried, setCarried] = useState<{ product: Service; group: Service[] } | null>(null);
  const [dropped, setDropped] = useState(false);

  const sensors = useSensors(
    // A few pixels of travel, so clicks on the name, checkbox and arrow stay clicks.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Long press, so a swipe still scrolls the list.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: jumpBetweenColumns }),
  );

  const find = (id: string | number) =>
    [...board.general, ...board.dealer].find((product) => product.id === id);
  const from = carried && scopeOf(carried.product);
  const lifted = useMemo(
    () => (carried ? new Set(carried.group.map((product) => product.id)) : NONE),
    [carried],
  );

  const announcements: Announcements = {
    onDragStart: ({ active }) => t("dealerProducts.drag.start", { name: find(active.id)?.name }),
    onDragOver: ({ active, over }) =>
      over
        ? t("dealerProducts.drag.over", {
            name: find(active.id)?.name,
            column: t(`dealerProducts.scope.${over.id}`),
          })
        : t("dealerProducts.drag.outside", { name: find(active.id)?.name }),
    onDragEnd: ({ active, over }) =>
      over
        ? t("dealerProducts.drag.drop", {
            name: find(active.id)?.name,
            column: t(`dealerProducts.scope.${over.id}`),
          })
        : t("dealerProducts.drag.cancel", { name: find(active.id)?.name }),
    onDragCancel: ({ active }) => t("dealerProducts.drag.cancel", { name: find(active.id)?.name }),
  };

  const finish = ({ over }: DragEndEvent) => {
    if (!carried || !from) return;
    const target = PRODUCT_SCOPES.find((scope) => scope === over?.id);
    const accepted = target === otherScope(from);
    setDropped(accepted);
    setCarried(null);
    if (accepted) onDrop(carried.group, target);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={columnUnderPointer}
      // Both columns are always on screen, so scrolling under the pointer would only get in the way.
      autoScroll={false}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t("dealerProducts.drag.instructions") },
      }}
      onDragStart={({ active }) => {
        const product = find(active.id);
        const scope = product && scopeOf(product);
        if (!product || !scope) return;
        setDropped(false);
        setCarried({ product, group: productsToMove(product, board[scope], selected) });
      }}
      onDragEnd={finish}
      onDragCancel={() => setCarried(null)}
    >
      {children({ from, lifted })}
      {/* Released outside a target, the card glides back; an accepted drop hands over to the dialog. */}
      <DragOverlay
        style={{ width: DRAG_CARD_WIDTH }}
        modifiers={[centerCardOnPointer]}
        dropAnimation={dropped ? null : defaultDropAnimation}
      >
        {carried && <ProductDragCard product={carried.product} count={carried.group.length} />}
      </DragOverlay>
    </DndContext>
  );
}
