"use client";

/**
 * The chat bubble's data and actions (docs/features/sites/messages.md): its state from the store's
 * own host, lines sent with words, a picture or both, the merchant's answers heard over the live
 * connection (or asked for every 3 seconds without one), and the ask for a contact when nobody
 * answers. The page talks only to its own host; the token stays in an HttpOnly cookie.
 */

import type { ChatHours } from "@orvistra/templates";
import { useCallback, useEffect, useRef, useState } from "react";
import { CHAT_API, CHAT_CONTACT_API, CHAT_LINES_API, CHAT_POLL_MS, CHAT_TICKET_API, type ChatProblem, chatProblemOf } from "./chat-rules";

export interface ChatLine {
  id: string;
  author: "shopper" | "merchant";
  body: string;
  pictureId: string | null;
  createdAt: string;
}

export interface ShopperChat {
  id: string;
  lines: ChatLine[];
  askContactIn: number | null;
  contactLeft: boolean;
}

export interface ChatState {
  state: "off" | "open" | "away";
  hours: ChatHours | null;
  timeZone: string;
  chat: ShopperChat | null;
}

/** Set when this browser started a chat, so a later page can listen for answers before the bubble is opened. Holds no token. */
const STARTED_KEY = "orvistra-chat-started";
const RETRY_MS = 5000;

async function problemOf(res: Response): Promise<ChatProblem> {
  const body = (await res.json().catch(() => null)) as { errorCode?: string } | null;
  return chatProblemOf(res.status, body?.errorCode);
}

export function useStoreChat({ realtimeUrl, language }: { realtimeUrl: string | null; language: "en" | "ar" }) {
  const [open, setOpenState] = useState(false);
  const [load, setLoad] = useState<"idle" | "loading" | "failed" | "ready">("idle");
  const [data, setData] = useState<ChatState | null>(null);
  const [newReply, setNewReply] = useState(false);
  /** The chat whose 5 minutes ran out while the page was open. */
  const [askedFor, setAskedFor] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const openRef = useRef(open);
  const dataRef = useRef(data);
  useEffect(() => {
    openRef.current = open;
    dataRef.current = data;
  });

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoad((now) => (now === "ready" ? now : "loading"));
    try {
      const res = await fetch(CHAT_API, { headers: { accept: "application/json" }, cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const next = ((await res.json()) as { data: ChatState }).data;
      // A line from the store while the bubble is closed: say so on the bubble.
      const theirs = (chat: ShopperChat | null | undefined) => chat?.lines.filter((line) => line.author === "merchant").length ?? 0;
      if (dataRef.current && !openRef.current && theirs(next.chat) > theirs(dataRef.current.chat)) setNewReply(true);
      setData(next);
      if (!next.chat) window.localStorage.removeItem(STARTED_KEY);
      setLoad("ready");
    } catch {
      if (!quiet) setLoad("failed");
    }
  }, []);

  // A chat started on an earlier page: listen for answers before the bubble is opened again.
  useEffect(() => {
    if (!window.localStorage.getItem(STARTED_KEY)) return;
    const timer = setTimeout(() => void refresh(true));
    return () => clearTimeout(timer);
  }, [refresh]);

  /** Opening reads the chat again and clears the bubble's "new reply". */
  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next);
      if (next) {
        setNewReply(false);
        void refresh();
      }
    },
    [refresh],
  );

  const chatId = data?.chat?.id ?? null;

  // The live connection, while there is a chat: one socket that hears this chat only.
  useEffect(() => {
    if (!chatId || !realtimeUrl) return;
    let stopped = false;
    let socket: { disconnect: () => void; connect: () => void } | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    void import("socket.io-client").then(({ io }) => {
      if (stopped) return;
      const made = io(realtimeUrl, {
        path: "/v1/realtime",
        transports: ["websocket"],
        reconnectionDelayMax: 30_000,
        auth: (give) => {
          void fetch(CHAT_TICKET_API, { method: "POST" })
            .then((res) => (res.ok ? (res.json() as Promise<{ data: { ticket: string } }>) : null))
            .then((body) => give({ ticket: body?.data.ticket ?? "" }))
            .catch(() => give({ ticket: "" }));
        },
      });
      socket = made;
      made.on("ready", () => {
        setLive(true);
        void refresh(true);
      });
      made.on("chat.changed", () => void refresh(true));
      made.on("disconnect", (reason) => {
        setLive(false);
        // Closed by the server (a refused ticket, or its 15 minutes): try again with a new ticket, without hurrying.
        if (reason === "io server disconnect" && !stopped) retry = setTimeout(() => made.connect(), RETRY_MS);
      });
    });
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket?.disconnect();
      setLive(false);
    };
  }, [chatId, realtimeUrl, refresh]);

  // Without a live connection, an open chat asks for new lines every 3 seconds.
  useEffect(() => {
    if (!open || !chatId || live) return;
    const timer = setInterval(() => void refresh(true), CHAT_POLL_MS);
    return () => clearInterval(timer);
  }, [open, chatId, live, refresh]);

  // Nobody answered for 5 minutes: ask how to reach the shopper. The API says when, from its own clock.
  const askIn = data?.chat?.askContactIn ?? null;
  useEffect(() => {
    if (askIn === null || askIn === 0) return;
    const timer = setTimeout(() => setAskedFor(chatId), askIn * 1000);
    return () => clearTimeout(timer);
  }, [askIn, chatId]);
  const asking = askIn !== null && (askIn === 0 || askedFor === chatId);

  /** Sends a line; the problem when it was not sent (what was typed is the caller's to keep). */
  const send = useCallback(
    async (body: string, picture: File | null): Promise<ChatProblem | null> => {
      const form = new FormData();
      if (body.trim()) form.set("body", body.trim());
      if (picture) form.set("file", picture);
      const starting = !data?.chat;
      if (starting) form.set("language", language);
      try {
        const res = await fetch(starting ? CHAT_API : CHAT_LINES_API, { method: "POST", body: form });
        if (!res.ok) {
          const problem = await problemOf(res);
          if (problem === "gone") setData((now) => (now ? { ...now, chat: null } : now));
          if (problem === "away" || problem === "off") void refresh(true);
          return problem;
        }
        const sent = ((await res.json()) as { data: { chat: ShopperChat } }).data.chat;
        if (starting) window.localStorage.setItem(STARTED_KEY, "1");
        setData((now) => (now ? { ...now, chat: sent } : now));
        return null;
      } catch {
        return "failed";
      }
    },
    [data?.chat, language, refresh],
  );

  /** Leaves how to reach the shopper: the API's refusals by field, or a failure. */
  const leaveContact = useCallback(async (contact: { name: string; email: string; phone: string }): Promise<{ ok: true } | { ok: false; details: unknown }> => {
    try {
      const fields = Object.fromEntries(Object.entries(contact).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value));
      const res = await fetch(CHAT_CONTACT_API, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(fields) });
      if (!res.ok) return { ok: false, details: ((await res.json().catch(() => null)) as { details?: unknown } | null)?.details };
      const chat = ((await res.json()) as { data: ShopperChat }).data;
      setData((now) => (now ? { ...now, chat } : now));
      return { ok: true };
    } catch {
      return { ok: false, details: null };
    }
  }, []);

  return { open, setOpen, load, data, refresh, newReply, asking, send, leaveContact };
}
