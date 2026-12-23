/** Drag behaviour of the two-column board: what counts as "over", and keyboard moves. */
import {
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
  type Modifier,
} from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";

/** The dragged card is narrower than a row, so it never covers the target column. */
export const DRAG_CARD_WIDTH = 288;

/** Keeps that narrower card centred on the pointer wherever the row was grabbed. */
export const centerCardOnPointer: Modifier = ({ activatorEvent, activeNodeRect, transform }) => {
  const pointer = activatorEvent && getEventCoordinates(activatorEvent);
  if (!pointer || !activeNodeRect) return transform;
  return { ...transform, x: transform.x + pointer.x - activeNodeRect.left - DRAG_CARD_WIDTH / 2 };
};

/**
 * With a mouse or finger the column under the pointer is the target, however
 * wide the dragged card is. A keyboard drag has no pointer, so the card's own
 * rectangle decides.
 */
export const columnUnderPointer: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args);

/** Left/right jump straight to the column on that side; other keys do nothing. */
export const jumpBetweenColumns: KeyboardCoordinateGetter = (
  event,
  { currentCoordinates, context: { collisionRect, droppableRects } },
) => {
  const direction = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
  if (direction === 0 || !collisionRect) return undefined;
  event.preventDefault();
  const center = collisionRect.left + collisionRect.width / 2;
  const target = [...droppableRects.values()].find((rect) =>
    direction === 1 ? rect.left > center : rect.right < center,
  );
  if (!target) return undefined;
  return {
    x: target.left + (target.width - collisionRect.width) / 2,
    y: currentCoordinates.y,
  };
};
