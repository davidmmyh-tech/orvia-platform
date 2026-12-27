import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { conversationQuery } from "../../shared/chat-queries";
import { chatsKey } from "../../shared/chat-queries";
import { type ChatPicture, sendMessage, startChat, streamReply } from "../../shared/chat.service";
import { useActivity } from "./use-activity";

/** The person's message, shown at once while it is saved and answered. */
export interface Draft {
  content: string;
  /** The pictures sent with it: workspace files, by id. */
  pictures: ChatPicture[];
}

/**
 * A chat (ai-and-chat.md): its messages, and sending. With no chat yet (`conversationId` null), the
 * first message starts one and `onStarted` is told its id; its reply streams on as for any message. A message is saved, then its reply
 * streams in; Stop ends the reply, and what was written is kept. `onExchange` runs after each, for
 * what the page shows beside the chat (the campaign's summary and credits). No markup.
 */
export function useChat(workspaceId: string, conversationId: string | null, onExchange?: () => void, onStarted?: (id: string) => void) {
  const queryClient = useQueryClient();
  const conversation = useQuery({ ...conversationQuery(workspaceId, conversationId ?? ""), enabled: conversationId !== null });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  /** What the Team chat is doing now, when it is not writing its words. */
  const activity = useActivity();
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
      // The list of chats: this one moved to the top.
      queryClient.invalidateQueries({ queryKey: chatsKey(workspaceId) }),
    ]);
  };

  /** Streams the reply to the conversation's last message, then shows it saved. */
  const answer = async (id: string, withPictures = false) => {
    const controller = new AbortController();
    const mine = ++run.current;
    stop.current = controller;
    setReply("");
    // What every reply starts from, before a word is written: the pictures sent, else the brief, or the campaign the chat is about.
    activity.start(withPictures ? { step: "pictures" } : conversation.data?.conversation.campaignId ? { step: "campaign" } : { step: "brief" });
    setSavedId(null);
    setStreaming(true);
    try {
      const saved = await streamReply(workspaceId, id, {
        signal: controller.signal,
        onOpen: () => activity.then({ step: "thinking" }),
        onReading: (reads) => activity.then(...reads.map((read) => ({ step: "reading" as const, ...read })), { step: "answering" }),
        onPreparing: (kind) => activity.start({ step: "preparing", kind }),
        onText: (text) => {
          activity.end();
          setReply((current) => (current ?? "") + text);
        },
      });
      if (saved) setSavedId(saved.id);
    } catch (caught) {
      if (!controller.signal.aborted)
        setError(caught instanceof ApiError ? caught.errorCode : "unknown");
    } finally {
      stop.current = null;
      activity.end();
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
        if (conversationId !== null) {
          await sendMessage(workspaceId, conversationId, content, fileIds);
          return conversationId;
        }
        const started = await startChat(workspaceId, content, fileIds);
        queryClient.setQueryData(conversationQuery(workspaceId, started.conversation.id).queryKey, started);
        onStarted?.(started.conversation.id);
        return started.conversation.id;
      } catch (caught) {
        setDraft(null);
        throw caught;
      }
    },
    // Not awaited: the mutation ends when the message is saved; the reply runs on its own.
    onSuccess: (id, { pictures }) => void answer(id, pictures.length > 0),
    onError: (caught) => setError(caught instanceof ApiError ? caught.errorCode : "unknown"),
  });

  return {
    conversation,
    /** The person's message while it is saved and answered. */
    draft,
    /** The reply as it is written; null when none is streaming. */
    reply,
    /** What the Team chat is doing now; null while its words are written, and when nothing runs. */
    activity: activity.now,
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
    /** Asks again for the reply to the last message (after one failed, or never started). */
    retry: () => {
      setError(null);
      if (conversationId !== null) void answer(conversationId);
    },
    stop: () => stop.current?.abort(),
  };
}
