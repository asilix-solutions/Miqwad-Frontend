import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Ban, RefreshCw, ArrowLeft } from "lucide-react";
import { useAppSelector } from "@app/store";
import { ProviderPageHeader, ProviderSkeleton } from "@shared/provider-ui";
import { useToast } from "@shared/components/ui/toastContext";
import { cn } from "@shared/lib/utils";
import { AppError } from "@shared/types/api";
import { chatApi } from "../api/chatApi";
import { useChatHub } from "../hooks/useChatHub";
import {
  chatKeys,
  useConversationsQuery,
  useMessagesQuery,
  useUnreadCountQuery,
} from "../hooks/useChatHistory";
import { useChatDrafts } from "../hooks/useChatDrafts";
import {
  useBlockUserMutation,
  useBlockedUsersQuery,
  type BlockRequest,
} from "../hooks/useUserBlocking";
import { resolveBlockState } from "../lib/blockState";
import { serverRejectionReason } from "../lib/chatErrors";
import { resolveCurrentUserId } from "../lib/currentUser";
import { BlockedNotice } from "./BlockedNotice";
import { BlockedUsersDialog } from "./BlockedUsersDialog";
import { BlockUserDialog } from "./BlockUserDialog";
import { ConversationList } from "./ConversationList";
import { ChatWindow } from "./ChatWindow";
import { MessageComposer } from "./MessageComposer";
import type { Conversation, ConversationDetail, MessageInput } from "../types";

function subscribeVisibility(callback: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", callback);
  document.addEventListener("visibilitychange", callback);
  return () => {
    media.removeEventListener("change", callback);
    document.removeEventListener("visibilitychange", callback);
  };
}
const getVisibility = () =>
  `${document.visibilityState}:${window.matchMedia("(min-width: 768px)").matches}`;
export function ChatScreen({ role }: { role: "workshop" | "scrap" }) {
  const userId = resolveCurrentUserId(useAppSelector((state) => state.auth.user?.id)) ?? -1;
  // Remount drafts on account change; no media/draft state can cross users.
  return <ChatSession key={userId} role={role} userId={userId} />;
}
function ChatSession({ role, userId }: { role: "workshop" | "scrap"; userId: number }) {
  const { t, i18n } = useTranslation();
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const visibility = useSyncExternalStore(subscribeVisibility, getVisibility, () => "hidden:false");
  const visible = visibility.startsWith("visible:") && (visibility.endsWith("true") || mobileOpen);
  const list = useConversationsQuery(userId, page);
  const unread = useUnreadCountQuery(userId);
  const listed = list.data?.items.find((c) => c.conversationId === selected?.conversationId);
  const peer = listed ?? selected;
  const id = peer?.conversationId ?? null;
  const draftKey = id !== null ? `conversation:${id}` : `new:${peer?.peerId}`;
  const history = useMessagesQuery(userId, id, visible);
  const { status, confirmDeleted, reconcileMessage } = useChatHub(userId, visible, id);
  const drafts = useChatDrafts();
  const toast = useToast();
  const blockedUsers = useBlockedUsersQuery(userId);
  const blocking = useBlockUserMutation(userId);
  const [blockTarget, setBlockTarget] = useState<BlockRequest | null>(null);
  const [blockError, setBlockError] = useState<string | null>(null);
  const [isBlockedListOpen, setIsBlockedListOpen] = useState(false);
  const blockedUserIds = useMemo(
    () => new Set(blockedUsers.data?.map((user) => user.userId)),
    [blockedUsers.data],
  );
  const pendingBlockUserId = blocking.isPending ? blocking.variables.userId : null;
  // A conversation outside the current list page is only refreshed through its detail.
  const blockState = peer
    ? resolveBlockState(
        listed ?? { ...peer, ...history.data?.conversation, peerId: peer.peerId },
        blockedUsers.data,
      )
    : "none";
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const refreshSummaries = useCallback(async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: chatKeys.lists(userId) }),
      cache.invalidateQueries({ queryKey: chatKeys.unread(userId) }),
    ]);
  }, [cache, userId]);
  const [readError, setReadError] = useState<number | null>(null);
  const [readRetry, setReadRetry] = useState(0);
  const attempted = useRef("");
  const incoming = (history.data?.messages ?? [])
    .filter((m) => m.receiverId === userId)
    .map((m) => m.id)
    .join(",");
  useEffect(() => {
    if (!visible || id === null || !history.isSuccess) {
      attempted.current = "";
      return;
    }
    const attempt = `${id}:${incoming}:${readRetry}`;
    if (attempted.current === attempt) return;
    attempted.current = attempt;
    const viewedIds = new Set(incoming.split(",").filter(Boolean).map(Number));
    void chatApi
      .markRead(id)
      .then(() => {
        if (!alive.current) return;
        setReadError((failedId) => (failedId === id ? null : failedId));
        cache.setQueryData<ConversationDetail>(chatKeys.messages(userId, id), (old) =>
          old
            ? {
                ...old,
                messages: old.messages.map((m) =>
                  m.receiverId === userId && viewedIds.has(m.id) ? { ...m, isRead: true } : m,
                ),
              }
            : undefined,
        );
        void refreshSummaries();
      })
      .catch(() => {
        if (alive.current) setReadError(id);
      });
  }, [visible, id, incoming, readRetry, history.isSuccess, cache, userId, refreshSummaries]);
  const select = (conversation: Conversation) => {
    setSelected(conversation);
    setMobileOpen(true);
    setReadError(null);
  };
  const start = (peerId: number) => {
    select(
      list.data?.items.find((c) => c.peerId === peerId) ?? {
        peerId,
        peerName: "",
        unreadCount: 0,
        isBlocked: false,
      },
    );
  };
  const send = async (input: MessageInput) => {
    if (!alive.current) return;
    if (!peer || userId <= 0) throw new Error("Missing chat identity");
    let createdDraftKey: string | undefined;
    if (id !== null) {
      const message = await chatApi.sendMessage(id, input);
      if (!alive.current) return;
      await cache.cancelQueries({ queryKey: chatKeys.messages(userId, id) });
      if (!alive.current) return;
      cache.setQueryData<ConversationDetail>(chatKeys.messages(userId, id), (old) =>
        old
          ? { ...old, messages: reconcileMessage(old.messages, message) }
          : { conversation: peer, messages: reconcileMessage([], message) },
      );
    } else {
      const result = await chatApi.createConversation({ ...input, receiverId: peer.peerId });
      if (!alive.current) return;
      const createdId = result.conversation.conversationId;
      if (createdId !== undefined) {
        cache.setQueryData(chatKeys.messages(userId, createdId), result);
        createdDraftKey = `conversation:${createdId}`;
      }
      setSelected((current) => (current === selected ? result.conversation : current));
    }
    void refreshSummaries();
    return createdDraftKey;
  };
  const sendOrRefreshBlock = async (input: MessageInput) => {
    try {
      return await send(input);
    } catch (error) {
      // Blocks are not pushed in real time, so a rejected send may be the first sign of one.
      if (error instanceof AppError && error.status === 400) {
        void blockedUsers.refetch();
        void refreshSummaries();
        if (id !== null) void history.refetch();
      }
      throw error;
    }
  };
  const blockFailure = (error: unknown) => serverRejectionReason(error) ?? t("chat.block.failed");
  const confirmBlock = async (request: BlockRequest) => {
    setBlockError(null);
    try {
      await blocking.mutateAsync(request);
      if (!alive.current) return;
      setBlockTarget(null);
      toast.success(t("chat.block.blocked", { name: request.name }));
    } catch (error) {
      if (alive.current) setBlockError(blockFailure(error));
    }
  };
  const unblock = async (target: { userId: number; name: string }) => {
    const name = target.name || t("chat.media.unknownPeer");
    try {
      await blocking.mutateAsync({ action: "unblock", userId: target.userId, name });
      if (alive.current) toast.success(t("chat.block.unblocked", { name }));
    } catch (error) {
      if (alive.current) toast.error(blockFailure(error));
    }
  };
  const edit = async (messageId: number, text: string) => {
    if (id === null) return;
    const updated = await chatApi.editMessage(messageId, text);
    if (!alive.current) return;
    await cache.cancelQueries({ queryKey: chatKeys.messages(userId, id) });
    if (!alive.current) return;
    cache.setQueryData<ConversationDetail>(chatKeys.messages(userId, id), (old) =>
      old
        ? { ...old, messages: reconcileMessage(old.messages, { ...updated, conversationId: id }) }
        : undefined,
    );
    void refreshSummaries();
  };
  const remove = async (messageId: number) => {
    if (id === null) return;
    await chatApi.deleteMessage(messageId);
    if (!alive.current) return;
    confirmDeleted(messageId);
    await cache.cancelQueries({ queryKey: chatKeys.messages(userId, id) });
    if (!alive.current) return;
    cache.setQueryData<ConversationDetail>(chatKeys.messages(userId, id), (old) =>
      old ? { ...old, messages: old.messages.filter((m) => m.id !== messageId) } : undefined,
    );
    void refreshSummaries();
  };
  const reload = () => {
    void list.refetch();
    void unread.refetch();
    void blockedUsers.refetch();
    if (id !== null && visible) void history.refetch();
  };
  const retryButton = (onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 items-center gap-2 rounded border px-3 text-sm"
    >
      <RefreshCw size={16} />
      {t("chat.errorRetry")}
    </button>
  );
  const draft = peer
    ? (drafts.drafts[draftKey] ?? { text: "", attachments: [], busy: false, uncertain: false })
    : null;
  return (
    <div
      dir={i18n.dir()}
      className="flex h-[calc(100dvh-112px)] min-h-0 w-full min-w-0 flex-col gap-2 [contain:inline-size] sm:gap-3"
    >
      <ProviderPageHeader
        title={t(`chat.title.${role}`)}
        subtitle={t(`chat.subtitle.${role}`)}
        className={cn(
          "shrink-0 [&_h1]:text-xl md:[&_h1]:text-2xl [&_p]:hidden md:[&_p]:block",
          mobileOpen && "sr-only md:not-sr-only",
        )}
      />
      <div className="flex min-w-0 shrink-0 items-center justify-between gap-2 text-xs">
        <span role="status" className="min-w-0 [overflow-wrap:anywhere]">
          {unread.isError
            ? t("chat.media.unreadFailed")
            : unread.data !== undefined
              ? t("chat.media.unreadTotal", { count: unread.data })
              : ""}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setIsBlockedListOpen(true)}
            className="inline-flex min-h-9 items-center gap-1 rounded border px-2"
          >
            <Ban size={14} aria-hidden />
            {blockedUserIds.size > 0
              ? t("chat.block.listButtonCount", { count: blockedUserIds.size })
              : t("chat.block.listTitle")}
          </button>
          <button
            type="button"
            onClick={reload}
            className="inline-flex min-h-9 items-center gap-1 rounded border px-2"
          >
            <RefreshCw size={14} />
            {t("chat.media.refresh")}
          </button>
        </div>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-divider)] bg-[var(--color-surface)]">
        <div
          className={cn(
            "flex min-h-0 w-full min-w-0 shrink-0 flex-col border-[var(--color-divider)] md:flex md:w-56 md:border-e xl:w-72",
            mobileOpen && "hidden",
          )}
        >
          {list.isPending ? (
            <div className="space-y-3 p-4">
              <ProviderSkeleton variant="block" height={56} />
              <ProviderSkeleton variant="block" height={56} />
            </div>
          ) : list.isError ? (
            <div role="alert" className="space-y-3 p-4">
              <p>{t("chat.errorTitle")}</p>
              {retryButton(() => void list.refetch())}
            </div>
          ) : (
            <div className="min-h-0 min-w-0 flex-1">
              <ConversationList
                conversations={list.data.items}
                activeConversationId={id}
                currentUserId={userId > 0 ? userId : null}
                blockedUserIds={blockedUserIds}
                onSelect={select}
                onStartChat={start}
              />
            </div>
          )}
          {list.data && (list.data.totalPages > 1 || page > 1) && (
            <nav
              aria-label={t("chat.media.pages")}
              className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-t p-2 text-xs"
            >
              <button
                className="min-h-11 px-2"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {t("chat.media.previous")}
              </button>
              <span dir="ltr">
                {page} / {list.data.totalPages}
              </span>
              <button
                className="min-h-11 px-2"
                disabled={page >= list.data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t("chat.media.next")}
              </button>
            </nav>
          )}
        </div>
        <div
          className={cn(
            "flex min-h-0 min-w-0 flex-1 flex-col",
            mobileOpen ? "flex" : "hidden md:flex",
          )}
        >
          {readError !== null && readError === id && (
            <div role="alert" className="flex flex-wrap items-center gap-2 p-2 text-xs">
              {t("chat.media.readFailed")}
              {retryButton(() => setReadRetry((n) => n + 1))}
            </div>
          )}
          {history.isError && history.data && (
            <div role="alert" className="flex shrink-0 flex-wrap items-center gap-2 p-2 text-xs">
              {t("chat.errorTitle")}
              {retryButton(() => void history.refetch())}
            </div>
          )}
          {id !== null && !history.data && (history.isPending || history.isError) ? (
            <div className="space-y-3 p-4">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-11 items-center gap-2 md:hidden"
              >
                <ArrowLeft size={18} className="rtl:rotate-180" />
                {t("chat.back")}
              </button>
              {history.isError ? (
                <>
                  <p role="alert">{t("chat.errorTitle")}</p>
                  {retryButton(() => void history.refetch())}
                </>
              ) : (
                <ProviderSkeleton variant="block" height={64} />
              )}
            </div>
          ) : (
            <ChatWindow
              key={draftKey}
              peer={peer}
              messages={history.data?.messages ?? []}
              currentUserId={userId}
              status={status}
              onEdit={edit}
              onDelete={remove}
              onBack={() => setMobileOpen(false)}
              blockMenu={
                peer && id !== null
                  ? {
                      isBlockedByMe: blockState === "byMe",
                      disabled: blocking.isPending || draft?.busy === true,
                      onToggle: () => {
                        if (blockState === "byMe") {
                          void unblock({ userId: peer.peerId, name: peer.peerName });
                          return;
                        }
                        setBlockError(null);
                        setBlockTarget({
                          action: "block",
                          userId: peer.peerId,
                          name: peer.peerName || t("chat.media.unknownPeer"),
                        });
                      },
                    }
                  : undefined
              }
              composer={
                peer && blockState !== "none" ? (
                  <BlockedNotice
                    state={blockState}
                    isUnblocking={pendingBlockUserId === peer.peerId}
                    onUnblock={() => void unblock({ userId: peer.peerId, name: peer.peerName })}
                    onRetry={blockedUsers.isError ? () => void blockedUsers.refetch() : undefined}
                  />
                ) : peer && draft ? (
                  <MessageComposer
                    key={draftKey}
                    status={status}
                    isVisible={visible}
                    draft={draft}
                    onText={(value) => drafts.changeText(draftKey, value)}
                    onFiles={(files, duration) => drafts.add(draftKey, files, duration)}
                    onRemove={(attachmentId) => drafts.remove(draftKey, attachmentId)}
                    onSend={() => drafts.send(draftKey, sendOrRefreshBlock)}
                    onCheck={reload}
                    onDiscard={() => drafts.discard(draftKey)}
                  />
                ) : null
              }
            />
          )}
        </div>
      </div>
      {blockTarget && (
        <BlockUserDialog
          name={blockTarget.name}
          isPending={blocking.isPending}
          error={blockError}
          onConfirm={() => void confirmBlock(blockTarget)}
          onClose={() => setBlockTarget(null)}
        />
      )}
      {isBlockedListOpen && (
        <BlockedUsersDialog
          users={blockedUsers.data}
          isError={blockedUsers.isError}
          pendingUserId={pendingBlockUserId}
          onUnblock={(user) => void unblock(user)}
          onRetry={() => void blockedUsers.refetch()}
          onClose={() => setIsBlockedListOpen(false)}
        />
      )}
    </div>
  );
}
