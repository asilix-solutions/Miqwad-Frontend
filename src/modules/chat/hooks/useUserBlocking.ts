import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { chatApi } from "../api/chatApi";
import { mayAlreadyBeDone, type BlockAction } from "../lib/blockState";
import type { BlockedUser } from "../types";
import { chatKeys } from "./useChatHistory";

export interface BlockRequest {
  action: BlockAction;
  userId: number;
  name: string;
}

export function useBlockedUsersQuery(userId: number) {
  return useQuery({
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryKey: chatKeys.blockedUsers(userId),
    queryFn: ({ signal }) => chatApi.listBlockedUsers(signal),
    enabled: userId > 0,
  });
}

/** Resolves only after the cached conversations reflect the change, so the UI never half-updates. */
export function useBlockUserMutation(userId: number) {
  const cache = useQueryClient();
  const listKey = chatKeys.blockedUsers(userId);
  const refreshConversations = () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: chatKeys.lists(userId) }),
      cache.invalidateQueries({ queryKey: chatKeys.allMessages(userId) }),
    ]);

  return useMutation({
    mutationFn: async ({ action, userId: target }: BlockRequest) => {
      try {
        await (action === "block" ? chatApi.blockUser(target) : chatApi.unblockUser(target));
      } catch (error) {
        if (!mayAlreadyBeDone(action, error)) throw error;
        const current = await chatApi.listBlockedUsers();
        const isListed = current.some((user) => user.userId === target);
        if (isListed !== (action === "block")) throw error;
      }
    },
    onSuccess: async (_result, { action, userId: target, name }) => {
      const patchList = async () => {
        await cache.cancelQueries({ queryKey: listKey });
        cache.setQueryData<BlockedUser[]>(listKey, (old) => {
          if (!old) return old;
          const others = old.filter((user) => user.userId !== target);
          return action === "block" ? [{ userId: target, name }, ...others] : others;
        });
      };
      // The list says who owns a block, so it must never lag behind a raised `isBlocked`
      // flag: added before the conversations refresh, removed only after it.
      if (action === "block") await patchList();
      await refreshConversations();
      if (action === "unblock") await patchList();
      void cache.invalidateQueries({ queryKey: listKey });
    },
    onError: () => {
      // The request may have reached the server; show whatever is true now.
      void cache.invalidateQueries({ queryKey: listKey });
      void refreshConversations();
    },
  });
}
