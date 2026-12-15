import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { conversationQuery, conversationsQuery } from "../../shared/chat-queries";
import {
  type ChatPicture,
  deleteConversation,
  sendMessage,
  startConversation,
  streamReply,
} from "../../shared/chat.service";

/** The person's message, shown at once while it is saved and answered. */
export interface Draft {
  content: string;
  /** The pictures sent with it: workspace files, by id. */
  pictures: ChatPicture[];
}

/**
 * The chat of a workspace (ai-and-chat.md): its conversations, the open one, and sending. A message
 * is saved, then its reply streams in; Stop ends the reply, and what was written is kept. No markup.
 */
export function useChat(workspaceId: string, conversationId: string | null) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const list = useQuery(conversationsQuery(workspaceId));
  const conversation = useQuery({
    ...conversationQuery(workspaceId, conversationId ?? ""),
    enabled: conversationId !== null,
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The saved reply's id: once the conversation shows it, the streamed copy steps aside.
  const [savedId, setSavedId] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  // True while a reply streams. The refresh after it does not hold up the next message.
  const [streaming, setStreaming] = useState(false);
  // Each reply run's number: a run's late clean-up never clears a newer message.
  const run = useRef(0);

  const refresh = async (id: string | null) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: conversationsQuery(workspaceId).queryKey }),
      id &&
        queryClient.invalidateQueries({ queryKey: conversationQuery(workspaceId, id).queryKey }),
      // The credits left, in the top bar.
      queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
    ]);
  };

  /** Streams the reply to the conversation's last message, then shows it saved. */
  const answer = async (id: string) => {
    const controller = new AbortController();
    const mine = ++run.current;
    stop.current = controller;
    setReply("");
    setSavedId(null);
    setStreaming(true);
    try {
      const saved = await streamReply(workspaceId, id, {
        signal: controller.signal,
        onText: (text) => setReply((current) => (current ?? "") + text),
      });
      if (saved) setSavedId(saved.id);
    } catch (caught) {
      if (!controller.signal.aborted)
        setError(caught instanceof ApiError ? caught.errorCode : "unknown");
    } finally {
      stop.current = null;
      setStreaming(false);
    }
    // The draft and the streamed copy stay until the saved messages show (the page hides them then).
    await refresh(id);
    if (run.current === mine) {
      setDraft(null);
      setReply(null);
    }
  };

  const send = useMutation({
    mutationFn: async ({ content, pictures }: Draft) => {
      setError(null);
      setDraft({ content, pictures });
      const fileIds = pictures.flatMap((picture) => (picture.fileId ? [picture.fileId] : []));
      try {
        if (conversationId) {
          await sendMessage(workspaceId, conversationId, content, fileIds);
          return conversationId;
        }
        const started = await startConversation(workspaceId, content, fileIds);
        await queryClient.invalidateQueries({ queryKey: conversationsQuery(workspaceId).queryKey });
        await navigate({
          to: "/w/$workspaceId/chat",
          params: { workspaceId },
          search: { c: started.id },
        });
        return started.id;
      } catch (caught) {
        setDraft(null);
        throw caught;
      }
    },
    // Not awaited: the mutation ends when the message is saved; the reply runs on its own.
    onSuccess: (id) => void answer(id),
    onError: (caught) => setError(caught instanceof ApiError ? caught.errorCode : "unknown"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteConversation(workspaceId, id),
    onSuccess: async (_, id) => {
      await queryClient.invalidateQueries({ queryKey: conversationsQuery(workspaceId).queryKey });
      if (id === conversationId)
        await navigate({ to: "/w/$workspaceId/chat", params: { workspaceId }, search: {} });
    },
  });

  return {
    list,
    conversation,
    /** The person's message while it is saved and answered. */
    draft,
    /** The reply as it is written; null when none is streaming. */
    reply,
    savedId,
    /** An errorCode to show, from sending or from the reply. */
    error,
    busy: send.isPending || streaming,
    /** A reply is being written now (Stop shows). */
    streaming,
    /** Whether the message was taken is told to `onResult`, so the composer keeps what a refusal sent back. */
    send: (content: string, pictures: ChatPicture[] = [], onResult?: (sent: boolean) => void) =>
      send.mutate(
        { content, pictures },
        { onSuccess: () => onResult?.(true), onError: () => onResult?.(false) },
      ),
    /** Asks again for the reply to the last message (after one failed). */
    retry: () => conversationId && void answer(conversationId),
    stop: () => stop.current?.abort(),
    remove,
  };
}
