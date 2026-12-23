"use client";

import type { ChatHours } from "@orvistra/templates";
import { type ContactFormView, ContactForm, type ContactProblem, problemsFromApi, reachProblems } from "@orvistra/templates/view";
import { type ClipboardEvent, type DragEvent, type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { backAt, CHAT_LINE_MAX, CHAT_PICTURE_TYPES, chatPictureAddress, type ChatProblem, pictureProblem } from "@/lib/chat-rules";
import { useStoreChat } from "@/lib/use-store-chat";

export interface ChatWords {
  open: string;
  close: string;
  title: string;
  newReply: string;
  intro: string;
  loading: string;
  loadFailed: string;
  retry: string;
  you: string;
  store: string;
  lineLabel: string;
  send: string;
  pictureAdd: string;
  pictureRemove: string;
  /** With `{name}`. */
  pictureChosen: string;
  pictureAlt: string;
  pictureDrop: string;
  problems: Record<Exclude<ChatProblem, "away">, string>;
  awayTitle: string;
  /** With `{day}` and `{time}`. */
  awayBack: string;
  awayLater: string;
  askTitle: string;
  askText: string;
  askSave: string;
  askDone: string;
  askFailed: string;
  nameLabel: string;
  emailLabel: string;
  phoneLabel: string;
  reachRequired: string;
  emailInvalid: string;
  phoneInvalid: string;
}

export interface ChatBubbleView {
  language: "en" | "ar";
  country: string;
  hours: ChatHours;
  timeZone: string;
  realtimeUrl: string | null;
  words: ChatWords;
  /** The contact form shown while the store is away, sent as `chat_away`. */
  away: ContactFormView;
}

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

/** Opens the browser's own file chooser from our button: the input is made here and never shown. */
function choosePicture(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = CHAT_PICTURE_TYPES.join(",");
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => resolve(null), { once: true });
    input.click();
  });
}

/**
 * The store's live chat (docs/features/sites/messages.md): a bubble at the foot of every page of a
 * public store whose chat is on, mounted by the store's layout like its footer, so no template
 * leaves it out. Within hours it chats; outside them it says when the store is back and takes a
 * message instead. Lines carry words, a picture or both; a picture can also be dropped or pasted.
 */
export function ChatBubble({ view }: { view: ChatBubbleView }) {
  const { words } = view;
  const chat = useStoreChat({ realtimeUrl: view.realtimeUrl, language: view.language });
  const [text, setText] = useState("");
  const [picture, setPicture] = useState<File | null>(null);
  const [problem, setProblem] = useState<ChatProblem | null>(null);
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [contactSaved, setContactSaved] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const lines = chat.data?.chat?.lines ?? [];
  const state = chat.data?.state ?? "off";
  const chatting = chat.data !== null && (state === "open" || chat.data.chat !== null);

  // The newest line in view, inside the list only.
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [lines.length, chat.open]);

  const preview = useMemo(() => (picture ? URL.createObjectURL(picture) : null), [picture]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    if (chat.open && chatting) field.current?.focus();
  }, [chat.open, chatting]);

  function take(file: File | null | undefined) {
    if (!file) return;
    const wrong = pictureProblem(file);
    setProblem(wrong);
    if (!wrong) setPicture(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || (!text.trim() && !picture)) return;
    setSending(true);
    const failed = await chat.send(text, picture);
    setSending(false);
    setProblem(failed);
    if (!failed) {
      setText("");
      setPicture(null);
    }
  }

  function close() {
    chat.setOpen(false);
    opener.current?.focus();
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (chatting) take(event.dataTransfer.files[0]);
  };
  const onPaste = (event: ClipboardEvent) => {
    const file = Array.from(event.clipboardData.files).find((item) => item.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      take(file);
    }
  };

  const back = backAt(view.hours, new Date(), view.timeZone, view.language);

  return (
    <div className="platform-page" data-testid="chat-bubble">
      {chat.open && (
        <section
          role="dialog"
          aria-labelledby="chat-title"
          onKeyDown={(event) => event.key === "Escape" && close()}
          onDragOver={(event) => {
            if (!chatting) return;
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className="fixed end-4 bottom-20 z-40 flex max-h-[min(36rem,calc(100dvh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-store border border-s-line bg-s-bg text-s-ink shadow-xl"
        >
          <header className="flex items-center justify-between gap-3 border-b border-s-line px-4 py-2">
            <h2 id="chat-title" className="font-s-heading text-lg font-semibold">
              {words.title}
            </h2>
            {/* Not the form's button style: a quiet one, the size of a tap. */}
            <button type="button" onClick={close} aria-label={words.close} className="!min-h-11 !bg-transparent !px-3 !text-s-ink">
              <span aria-hidden>✕</span>
            </button>
          </header>

          {chat.load === "loading" || chat.load === "idle" ? (
            <p role="status" aria-busy className="min-h-40 px-4 py-6 text-s-muted">
              {words.loading}
            </p>
          ) : chat.load === "failed" ? (
            <div className="min-h-40 space-y-3 px-4 py-6">
              <p role="alert">{words.loadFailed}</p>
              <button type="button" onClick={() => void chat.refresh()}>
                {words.retry}
              </button>
            </div>
          ) : state === "off" && !chat.data?.chat ? (
            <p className="px-4 py-6">{words.problems.off}</p>
          ) : !chatting ? (
            // Away: when the store is back, and a message instead of a chat.
            <div className="overflow-y-auto px-4 py-4">
              <p className="font-semibold">{words.awayTitle}</p>
              <p className="mb-4 text-s-muted">{back ? fill(words.awayBack, back) : words.awayLater}</p>
              <ContactForm form={view.away} />
            </div>
          ) : (
            <>
              <ol ref={list} aria-label={words.title} className="relative min-h-40 flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {lines.length === 0 && <li className="text-s-muted">{words.intro}</li>}
                {lines.map((line) => (
                  <li key={line.id} className={line.author === "shopper" ? "flex flex-col items-end" : "flex flex-col items-start"}>
                    <span className="sr-only">{line.author === "shopper" ? words.you : words.store}: </span>
                    <div className={`max-w-[85%] space-y-2 rounded-store px-3 py-2 ${line.author === "shopper" ? "bg-s-main text-s-on-main" : "bg-s-soft text-s-ink"}`}>
                      {line.pictureId && (
                        <a href={chatPictureAddress(line.pictureId)} target="_blank" rel="noreferrer" className="block">
                          {/* eslint-disable-next-line @next/next/no-img-element -- a private picture of this chat, served through the store's host. */}
                          <img src={chatPictureAddress(line.pictureId, true)} alt={words.pictureAlt} width={240} height={240} className="h-auto max-h-60 w-full rounded-store object-cover" />
                        </a>
                      )}
                      {line.body && <p className="m-0 break-words whitespace-pre-wrap">{line.body}</p>}
                    </div>
                  </li>
                ))}
              </ol>

              {chat.asking && !chat.data?.chat?.contactLeft && <AskContact view={view} leave={chat.leaveContact} onSaved={() => setContactSaved(true)} />}
              {contactSaved && chat.data?.chat?.contactLeft && (
                <p role="status" className="m-0 border-t border-s-line bg-s-soft px-4 py-2 text-sm">
                  {words.askDone}
                </p>
              )}

              <form onSubmit={(event) => void submit(event)} onPaste={onPaste} className="border-t border-s-line px-4 py-3">
                {dragging && <p className="m-0 mb-2 rounded-store bg-s-soft p-3 text-center text-sm">{words.pictureDrop}</p>}
                {picture && preview && (
                  <div className="mb-2 flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- the shopper's own picture, before it is sent. */}
                    <img src={preview} alt="" width={48} height={48} className="size-12 rounded-store object-cover" />
                    <span className="min-w-0 flex-1 truncate text-sm">{fill(words.pictureChosen, { name: picture.name })}</span>
                    <button type="button" onClick={() => setPicture(null)} className="!min-h-11 !bg-transparent !px-3 !text-s-ink underline">
                      {words.pictureRemove}
                    </button>
                  </div>
                )}
                <label htmlFor="chat-line" className="sr-only">
                  {words.lineLabel}
                </label>
                <textarea
                  ref={field}
                  id="chat-line"
                  rows={2}
                  maxLength={CHAT_LINE_MAX}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  aria-describedby={problem ? "chat-problem" : undefined}
                  className="!my-0"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <button type="button" onClick={() => void choosePicture().then(take)} className="!bg-transparent !px-2 !text-s-ink underline">
                    {words.pictureAdd}
                  </button>
                  <button type="submit" disabled={sending || (!text.trim() && !picture)} aria-busy={sending || undefined}>
                    {words.send}
                  </button>
                </div>
                {/* Kept for a problem, so one appearing moves nothing. */}
                <p id="chat-problem" role="alert" className="m-0 mt-2 min-h-5 text-sm">
                  {problem && problem !== "away" ? words.problems[problem] : problem === "away" ? words.awayLater : ""}
                </p>
              </form>
            </>
          )}
        </section>
      )}

      <button
        ref={opener}
        type="button"
        onClick={() => (chat.open ? close() : chat.setOpen(true))}
        aria-expanded={chat.open}
        aria-label={chat.newReply ? `${words.open}, ${words.newReply}` : words.open}
        className="!fixed end-4 bottom-4 z-40 !min-h-14 !rounded-full !px-5 shadow-lg"
      >
        <span aria-hidden className="text-lg">
          💬
        </span>
        <span className="ms-2">{chat.open ? words.close : words.open}</span>
        {chat.newReply && <span aria-hidden className="absolute -top-1 -end-1 size-3.5 rounded-full border-2 border-s-bg bg-s-link" />}
      </button>
    </div>
  );
}

/** Asked when nobody answered for 5 minutes: how the store can reach the shopper later. */
function AskContact({ view, leave, onSaved }: { view: ChatBubbleView; leave: ReturnType<typeof useStoreChat>["leaveContact"]; onSaved: () => void }) {
  const { words } = view;
  const [input, setInput] = useState({ name: "", email: "", phone: "" });
  const [problems, setProblems] = useState<ContactProblem[]>([]);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const problem = (field: "email" | "phone") => problems.find((item) => item.field === field);
  const set = (key: keyof typeof input) => (event: { target: { value: string } }) => setInput((now) => ({ ...now, [key]: event.target.value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = reachProblems(input, view.country);
    setProblems(found);
    if (found.length > 0 || saving) return;
    setSaving(true);
    const result = await leave(input);
    setSaving(false);
    if (result.ok) return onSaved();
    const fromApi = problemsFromApi(result.details);
    setProblems(fromApi);
    setFailed(fromApi.length === 0);
  }

  const error = (field: "email" | "phone") => {
    const found = problem(field);
    if (!found) return null;
    const text = field === "phone" ? words.phoneInvalid : found.rule === "required" ? words.reachRequired : words.emailInvalid;
    return (
      <small id={`ask-${field}-error`} role="alert" className="block">
        {text}
      </small>
    );
  };

  return (
    <form onSubmit={(event) => void submit(event)} noValidate aria-labelledby="ask-title" className="border-t border-s-line bg-s-soft px-4 py-3 text-sm">
      <p id="ask-title" className="m-0 font-semibold">
        {words.askTitle}
      </p>
      <p className="m-0 text-s-muted">{words.askText}</p>
      <label htmlFor="ask-name">{words.nameLabel}</label>
      <input id="ask-name" type="text" autoComplete="name" maxLength={120} value={input.name} onChange={set("name")} />
      <div className="grid gap-x-3 sm:grid-cols-2">
        <p className="m-0">
          <label htmlFor="ask-email">{words.emailLabel}</label>
          <input id="ask-email" type="email" dir="ltr" autoComplete="email" maxLength={254} value={input.email} onChange={set("email")} aria-invalid={problem("email") ? true : undefined} aria-describedby={problem("email") ? "ask-email-error" : undefined} />
          {error("email")}
        </p>
        <p className="m-0">
          <label htmlFor="ask-phone">{words.phoneLabel}</label>
          <input id="ask-phone" type="tel" dir="ltr" autoComplete="tel" maxLength={32} value={input.phone} onChange={set("phone")} aria-invalid={problem("phone") ? true : undefined} aria-describedby={problem("phone") ? "ask-phone-error" : undefined} />
          {error("phone")}
        </p>
      </div>
      <p className="m-0 mt-2 flex items-center gap-3">
        <button type="submit" disabled={saving} aria-busy={saving || undefined}>
          {words.askSave}
        </button>
        {failed && <span role="alert">{words.askFailed}</span>}
      </p>
    </form>
  );
}
