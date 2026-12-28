/** The card that follows the pointer while a name is dragged. */
import type { Modifier } from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";

/** Narrower than a row, so it never covers the place it is dropped on. */
export const DRAG_CARD_WIDTH = 288;

/** Keeps that narrower card centred on the pointer wherever the row was grabbed. */
export const centerCardOnPointer: Modifier = ({ activatorEvent, activeNodeRect, transform }) => {
  const pointer = activatorEvent && getEventCoordinates(activatorEvent);
  if (!pointer || !activeNodeRect) return transform;
  return { ...transform, x: transform.x + pointer.x - activeNodeRect.left - DRAG_CARD_WIDTH / 2 };
};
