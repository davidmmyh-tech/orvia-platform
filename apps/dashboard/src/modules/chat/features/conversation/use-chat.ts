import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { conversationQuery } from "../../shared/chat-queries";
import { type ChatPicture, sendMessage, streamReply } from "../../shared/chat.service";

/** The person's message, shown at once while it is saved and answered. */
export interface Draft {
  content: string;
  /** The pictures sent with it: workspace files, by id. */
  pictures: ChatPicture[];
}

/**
 * A campaign's chat (ai-and-chat.md): its messages, and sending. A message is saved, then its reply
 * streams in; Stop ends the reply, and what was written is kept. `onExchange` runs after each, for
 * what the page shows beside the chat (the campaign's summary and credits). No markup.
 */
export function useChat(workspaceId: string, conversationId: string, onExchange?: () => void) {
  const queryClient = useQueryClient();
  const conversation = useQuery(conversationQuery(workspaceId, conversationId));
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

  const refresh = async (id: string) => {
    onExchange?.();
    await Promise.all([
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
        await sendMessage(workspaceId, conversationId, content, fileIds);
        return conversationId;
      } catch (caught) {
        setDraft(null);
        throw caught;
      }
    },
    // Not awaited: the mutation ends when the message is saved; the reply runs on its own.
    onSuccess: (id) => void answer(id),
    onError: (caught) => setError(caught instanceof ApiError ? caught.errorCode : "unknown"),
  });

  return {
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
    retry: () => void answer(conversationId),
    stop: () => stop.current?.abort(),
  };
}
