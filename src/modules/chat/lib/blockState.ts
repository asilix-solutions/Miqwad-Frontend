/**
 * @file blockState.ts
 *
 * The conversation DTO carries one `isBlocked` flag that does not say who placed
 * the block. My own blocked-users list settles it: listed means I blocked them.
 */
import { AppError } from "@shared/types/api";
import type { BlockedUser, Conversation } from "../types";

/** `unknown`: a block exists, but the list that names its owner is not loaded. */
export type BlockState = "none" | "byMe" | "byPeer" | "unknown";

export function resolveBlockState(
  peer: Pick<Conversation, "peerId" | "isBlocked">,
  blockedUsers: readonly BlockedUser[] | undefined,
): BlockState {
  if (blockedUsers?.some((user) => user.userId === peer.peerId)) return "byMe";
  if (!peer.isBlocked) return "none";
  return blockedUsers ? "byPeer" : "unknown";
}

export type BlockAction = "block" | "unblock";

/** 409 on block and 404 on unblock can mean the wanted state already holds; the list decides. */
export function mayAlreadyBeDone(action: BlockAction, error: unknown): boolean {
  return error instanceof AppError && error.status === (action === "block" ? 409 : 404);
}
