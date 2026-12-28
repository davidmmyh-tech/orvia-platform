import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { chatsKey, conversationQuery } from "../../shared/chat-queries";
import { type ChatMessage, type ChatPicture, sendMessage, startChat, stopReply, streamReply } from "../../shared/chat.service";
import type { Activity } from "./activity";
import { answeredAfter, aroundReply, heldCards, holdsOf, newestCards, withMessage } from "./thread-rules";
import { useActivity } from "./use-activity";
import { useUnanswered } from "./use-unanswered";

/** How often a chat is read again while a reply this page does not hear is written in it. The live connection says it sooner, when it is up. */
const FOLLOW_MS = 2_000;
/** How long after another reply ended the one still owed is asked for: two pages that wait for the same one do not then chase each other. */
const ASK_AGAIN_MS = 300;
const NONE: ChatMessage[] = [];

/** The person's message, shown at once while it is saved and answered. */
export interface Draft {
  content: string;
  /** The pictures sent with it: workspace files, by id. */
  pictures: ChatPicture[];
  /** Its id once it is saved: the chat's own copy then takes its place. */
  id: string | null;
}

/** The reply asked for here: its words so far, and the chat's last message when it was, which it comes after. */
interface Written {
  text: string;
  after: string;
}

const codeOf = (caught: unknown): string => (caught instanceof ApiError ? caught.errorCode : "unknown");

/**
 * A chat (ai-and-chat.md): its messages, and sending. With no chat yet (`conversationId` null), the
 * first message starts one and `onStarted` is told its id; its reply streams on as for any message. A message is saved, then its reply
 * streams in. The reply is the chat's, not this page's (A reply goes on): one being written for
 * someone else, or whose connection was lost, is followed by reading the chat again; Stop ends it
 * wherever it runs, and what was written is kept. A message sent while another reply was being
 * written gets its own once that one is over. `onExchange` runs after each reply, for
 * what the page shows beside the chat (the campaign's summary and credits). No markup.
 */
export function useChat(workspaceId: string, conversationId: string | null, onExchange?: () => void, onStarted?: (id: string) => void) {
  const queryClient = useQueryClient();
  // True while the reply asked for here streams. The reading after it does not hold up the next message.
  const [streaming, setStreaming] = useState(false);
  // From the end of the stream until the chat is read again: what the reply changed is not known yet.
  const [settling, setSettling] = useState(false);
  const conversation = useQuery({
    ...conversationQuery(workspaceId, conversationId ?? ""),
    enabled: conversationId !== null,
    refetchInterval: (query) => (!streaming && query.state.data?.replying ? FOLLOW_MS : false),
  });
  const messages = conversation.data?.messages ?? NONE;
  /** A reply is being written that this page does not hear: another person's, another tab's, or its own after the connection was lost. */
  const following = !streaming && (conversation.data?.replying ?? false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [written, setWritten] = useState<Written | null>(null);
  /** What the Team chat is doing now, when it is not writing its words. */
  const activity = useActivity();
  // `after`: the message whose reply went wrong, so an answer that came after all takes the error away.
  const [error, setError] = useState<{ code: string; after: string | null } | null>(null);
  /** The message sent here while another reply was being written: still owed one of its own. */
  const [owed, setOwed] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  if (stopping && !streaming && !following) setStopping(false);
  // Each reply run's number: a run's late clean-up never clears a newer one.
  const run = useRef(0);
  /** The reply being asked for, for Stop: which chat's, and whether it was pressed. */
  const asked = useRef<{ id: string; stop: boolean } | null>(null);

  const keyOf = (id: string) => conversationQuery(workspaceId, id).queryKey;
  /** Puts what this page just learned in the chat as it was read: a message that was saved, and that no reply is being written any more (`over`). */
  const learn = (id: string, saved: ChatMessage | null, over = false) =>
    queryClient.setQueryData(keyOf(id), (old) => (old ? { ...old, ...(over ? { replying: false } : {}), messages: saved ? withMessage(old.messages, saved) : old.messages } : old));
  const refresh = async (id: string) => {
    onExchange?.();
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: keyOf(id) }),
      // The credits left, in the top bar.
      queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
      // The list of chats: this one moved to the top.
      queryClient.invalidateQueries({ queryKey: chatsKey(workspaceId) }),
    ]);
  };
  const stopNow = (id: string) =>
    void stopReply(workspaceId, id).catch((caught: unknown) => {
      setStopping(false);
      setError({ code: codeOf(caught), after: null });
    });

  /** Asks for the reply to the chat's last message (`after`) and shows it as it is written, then as it was saved. */
  const answer = async (id: string, after: string, withPictures = false) => {
    const mine = ++run.current;
    const ask = { id, stop: false };
    asked.current = ask;
    setError(null);
    setOwed(null);
    setSettling(false);
    setWritten({ text: "", after });
    // What every reply starts from, before a word is written: the pictures sent, else the brief, or the campaign the chat is about.
    activity.start(withPictures ? { step: "pictures" } : conversation.data?.conversation.campaignId ? { step: "campaign" } : { step: "brief" });
    setStreaming(true);
    let saved: ChatMessage | null = null;
    let refused: string | null = null;
    try {
      saved = await streamReply(workspaceId, id, {
        onOpen: () => {
          activity.then({ step: "thinking" });
          // Pressed before the API had begun it, Stop had nothing to stop yet.
          if (ask.stop) stopNow(id);
        },
        onReading: (reads) => activity.then(...reads.map((read) => ({ step: "reading" as const, ...read })), { step: "answering" }),
        onPreparing: (kind) => activity.start({ step: "preparing", kind }),
        onText: (text) => {
          activity.end();
          setWritten((now) => (now ? { ...now, text: now.text + text } : now));
        },
      });
    } catch (caught) {
      if (caught instanceof ApiError) refused = caught.errorCode;
    }
    // Neither saved nor refused: the connection was lost, and the reply goes on without this page.
    const lost = saved === null && refused === null;
    if (asked.current === ask) asked.current = null;
    activity.end();
    if (saved || (refused && refused !== "chat_reply_running")) learn(id, saved, true);
    if (refused) {
      setWritten(null);
      // Another reply is being written, or the message was answered meanwhile: the chat says so once it is read, and neither is an error.
      if (refused === "chat_reply_running") setOwed(after);
      else if (refused !== "chat_nothing_to_answer") setError({ code: refused, after });
    }
    setStreaming(false);
    setSettling(true);
    await refresh(id);
    // The message is in the chat now. One written since stays.
    setDraft((now) => (now?.id === after ? null : now));
    if (run.current !== mine) return;
    setSettling(false);
    const read = queryClient.getQueryData(keyOf(id));
    const answered = read !== undefined && answeredAfter(read.messages, after);
    // The words that came before the connection was lost stay while the rest is followed.
    if (!lost || answered || !read?.replying) setWritten(null);
    if (lost && !answered && !read?.replying) setError({ code: "unknown", after });
  };

  const send = useMutation({
    mutationFn: async ({ content, pictures }: Omit<Draft, "id">): Promise<{ id: string; after: string }> => {
      setError(null);
      setDraft({ content, pictures, id: null });
      const fileIds = pictures.flatMap((picture) => (picture.fileId ? [picture.fileId] : []));
      try {
        if (conversationId !== null) {
          const saved = await sendMessage(workspaceId, conversationId, content, fileIds);
          learn(conversationId, saved);
          setDraft({ content, pictures, id: saved.id });
          return { id: conversationId, after: saved.id };
        }
        const started = await startChat(workspaceId, content, fileIds);
        const { id } = started.conversation;
        const after = started.messages.at(-1)!.id;
        queryClient.setQueryData(keyOf(id), started);
        setDraft({ content, pictures, id: after });
        onStarted?.(id);
        return { id, after };
      } catch (caught) {
        setDraft(null);
        throw caught;
      }
    },
    // Not awaited: the mutation ends when the message is saved; the reply runs on its own.
    onSuccess: ({ id, after }, { pictures }) => void answer(id, after, pictures.length > 0),
    onError: (caught) => setError({ code: codeOf(caught), after: null }),
  });

  // The other reply is over: the message sent meanwhile gets its own, unless that one answered it too.
  const askAgain = useEffectEvent((id: string) => {
    const last = messages.at(-1);
    if (last?.role === "user") void answer(id, last.id);
    else setOwed(null);
  });
  const free = owed !== null && !send.isPending && !streaming && !settling && !following;
  useEffect(() => {
    if (!free || conversationId === null) return;
    const timer = setTimeout(() => askAgain(conversationId), ASK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [free, conversationId]);

  /** The person's message is on its way: the chat as it was read does not have it yet. */
  const sending = draft !== null && (draft.id === null || !messages.some((message) => message.id === draft.id));
  const busy = send.isPending || streaming || following || owed !== null;
  const answering = busy || settling;
  // Once the chat has the reply, the copy written here steps aside: also when the chat was read before the stream said it ended.
  const words = written && !answeredAfter(messages, written.after) ? written : null;
  const reply = following || (words && (streaming || settling)) ? (words?.text ?? "") : null;
  const doing: Activity | null = following ? { step: "writing" } : activity.now;

  const last = messages.at(-1);
  const read = conversation.isFetchedAfterMount && !conversation.isError && conversation.data !== undefined;
  const unanswered = useUnanswered(read ? (last?.role === "user" && !answering && !sending ? last.id : null) : undefined, error !== null);
  const wrong = error && (error.after === null || (!following && !answeredAfter(messages, error.after))) ? error.code : null;

  return {
    conversation,
    /** The chat's messages, and those among them that come below the reply being written: said while it is. */
    messages,
    ...aroundReply(messages, reply === null ? null : (words?.after ?? null)),
    /** The person's message while the chat does not have it yet. */
    draft: sending ? draft : null,
    /** The reply being written: its words so far, empty when this page does not hear them; null when none is. */
    reply,
    /** What the Team chat is doing now; null while its words are written, and when nothing runs. */
    activity: doing,
    /** An errorCode to show, from sending or from the reply. */
    error: wrong,
    busy,
    /** A reply is being written now, here or elsewhere (Stop shows), and it was told to stop. */
    replying: streaming || following,
    stopping,
    /** The last message is a person's and nothing answers it. */
    unanswered,
    /** The cards that wait for the reply to what was said after them; the work a reply or a newer card may change; and the card each piece of work is shown in. */
    held: useMemo(() => (answering ? heldCards(messages, sending) : new Set<string>()), [messages, answering, sending]),
    holds: useMemo(() => holdsOf(messages, answering, sending), [messages, answering, sending]),
    newest: useMemo(() => newestCards(messages), [messages]),
    /** Whether the message was taken is told to `onResult`, so the composer keeps what a refusal sent back. */
    send: (content: string, pictures: ChatPicture[] = [], onResult?: (sent: boolean) => void) =>
      send.mutate(
        { content, pictures },
        { onSuccess: () => onResult?.(true), onError: () => onResult?.(false) },
      ),
    /** Asks again for the reply to the last message (after one failed, or never started). */
    retry: () => {
      if (conversationId !== null && last) void answer(conversationId, last.id);
    },
    stop: () => {
      const id = asked.current?.id ?? conversationId;
      if (id === null) return;
      if (asked.current) asked.current.stop = true;
      setStopping(true);
      stopNow(id);
    },
  };
}
