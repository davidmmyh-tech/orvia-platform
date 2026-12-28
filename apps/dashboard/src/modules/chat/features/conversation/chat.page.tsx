import { errorKeyOf } from "@orvistra/api-client/form";
import { CopyReply } from "./copy-reply";
import { ProposalCard } from "./proposal-card";
import { LogoTile } from "@orvistra/brand";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { formatNumber } from "@orvistra/content";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { cn } from "@orvistra/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArrowUp, CircleAlert, ImagePlus, RotateCw, Square } from "lucide-react";
import {
  type ClipboardEvent,
  type Dispatch,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
  type SetStateAction,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { ReplyChoices } from "@/lib/reply-choices";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import type { WorkspaceFile } from "@/lib/files/files.service";
import { PictureTile } from "@/lib/files/picture-tile";
import { ACCEPTED_TYPES } from "@/lib/files/upload-rules";
import { useUploadPictures } from "@/lib/files/use-file-library";
import { useT } from "@/lib/i18n";
import { type ReviewPlace, ReviewPlaceProvider } from "@/lib/review/review-place";
import { RICH_TEXT_CLASS, RichText } from "@/lib/rich-text";
import { useStickToBottom } from "@orvistra/ui/lib/use-stick-to-bottom";
import { CreditsWays } from "@/lib/credits-help";
import { creditsLeft, storageUse } from "@/lib/limits";
import type { Me } from "@/lib/session";
import type { TeamChatRole, ChatMessage, ChatPicture, ChatReplies } from "../../shared/chat.service";
import { WorkCard } from "../../shared/work-card";
import { canRecord, useVoice } from "../../shared/voice/use-voice";
import { VoiceButton } from "../../shared/voice/voice-button";
import { withSpoken } from "../../shared/voice/voice-rules";
import { FollowUp } from "./follow-up";
import { Suggestions } from "./suggestions";
import { activityText } from "./activity";
import { useChat } from "./use-chat";
import { useShownWork } from "./use-shown-work";

type Account = Me["accounts"][number];

/** What the composer needs to know before a message is written; the campaign page reads it with its list. */
export interface ChatAccess {
  /** Whether the team can reply now. Undefined while it is read. */
  replies: ChatReplies | undefined;
  /** The role of the team that answers in the chat, the Team chat: its replies carry its name and colour. Undefined while it is read. */
  role: TeamChatRole | undefined;
  /** The workspace's brief is complete: until it is, no reply is written. */
  briefReady: boolean;
  /** The model in use reads pictures. */
  pictures: boolean;
  maxPictures: number;
  /** A message can be spoken: the API can write a recording down. */
  voice: boolean;
}

/**
 * A campaign's chat (ai-and-chat.md), filling the space its page gives it: the messages on the
 * page's ground, the composer at the foot. Everyone in the workspace sees the same chat: another
 * person's message carries their name, and a reply written for them shows here too. The review
 * cards inside are told what was said after them (review-place.ts). UI only; see useChat.
 */

export function ChatPage({
  workspaceId,
  conversationId,
  account,
  access,
  onExchange,
  onStarted,
  replyActions,
  aboveComposer,
  work = null,
  onWorkShown,
  starter = "",
}: {
  workspaceId: string;
  /** Null: a new chat, started by the first message (`onStarted`). */
  conversationId: string | null;
  account: Account;
  access: ChatAccess;
  /** A message was sent or a reply ended: what the page shows beside the chat may have changed. */
  onExchange?: () => void;
  /** A new chat was started by the first message: the page can show it as the open one. */
  onStarted?: (id: string) => void;
  /** What a person can do with a saved reply, shown under it (rating it: reply-feedback). */
  replyActions?: (message: ChatMessage, conversationId: string) => ReactNode;
  /** A line above the composer, from another part of the workspace (what waits for the person in Tasks). */
  aboveComposer?: ReactNode;
  /** The piece of work whose card is brought into view, from the notice that led here; `onWorkShown` once it was. */
  work?: string | null;
  onWorkShown?: () => void;
  /** What the composer opens with, from the page that led here (a new campaign's goal). Nothing is sent: the person reads it, changes it and sends it. */
  starter?: string;
}) {
  const { t, locale } = useT();
  const chat = useChat(workspaceId, conversationId, onExchange, onStarted);
  // What is being written; a starter fills it, and the person sends it when it reads right.
  const [text, setText] = useState(starter);
  // The pictures added to the message being written: files of the workspace, by id.
  const [pictures, setPictures] = useState<ChatPicture[]>([]);
  const composer = useRef<HTMLTextAreaElement>(null);
  // The newest writing stays in view as it grows, unless the person scrolled up to read.
  const { scroller, content: log, follow } = useStickToBottom();
  useShownWork(work, scroller, onWorkShown);
  // The card the next step leads to, in this same chat.
  const [shown, setShown] = useState<string | null>(null);
  useShownWork(shown, scroller, () => setShown(null));
  // The card last led to, from here or from the notice that opened the page: it opens what it folds.
  const [led, setLed] = useState<{ to: string } | null>(() => (work ? { to: work } : null));
  const [linked, setLinked] = useState(work);
  if (work !== linked) {
    setLinked(work);
    if (work) setLed({ to: work });
  }
  const leadTo = useCallback((id: string) => {
    setShown(id);
    setLed({ to: id });
  }, []);
  // What the cards in this chat are told of it: which work a reply or a newer card may change, and the way to a card.
  const { holds } = chat;
  const place = useMemo<ReviewPlace>(() => ({ hold: (id) => holds.get(id) ?? null, show: leadTo, led }), [holds, leadTo, led]);
  const start = (words: string) => {
    setText(words);
    composer.current?.focus();
  };
  // Led here with words to send: the composer is where the person goes on.
  useEffect(() => {
    if (starter) composer.current?.focus();
    // Once, when the page opens: the words are the person's to change from then on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { replies } = access;
  const left = creditsLeft(account);
  const outOfCredits = left === 0;
  const canWrite = replies === "open" && access.briefReady && !outOfCredits;
  const send = (content: string) => {
    const sent = pictures;
    follow();
    setText("");
    setPictures([]);
    // A message the API refused comes back to the composer as it was written.
    chat.send(content, sent, (taken) => {
      if (taken) return;
      setText(content);
      setPictures(sent);
    });
  };
  const { messages, unanswered } = chat;
  const last = messages.at(-1);
  const failedLast = last?.role === "assistant" && last.status === "failed";
  const show = (message: ChatMessage) => (
    <Message
      key={message.id}
      voice={access.role}
      workspaceId={workspaceId}
      account={account}
      message={message}
      conversationId={conversationId}
      held={chat.held}
      newest={chat.newest}
      actions={conversationId !== null ? replyActions?.(message, conversationId) : undefined}
    />
  );

  // A campaign's chat shows the campaign's work even when no proposal in it does: one started on
  // its own page, or whose proposal was in messages since folded away.
  const campaignId = chat.conversation.data?.conversation.campaignId ?? null;
  const campaignShown = messages.some((m) => m.proposals.some((proposal) => proposal.items.some((item) => item.target === "campaign" && item.targetIds.includes(campaignId ?? ""))));

  // Nothing in the chat yet: the composer sits in the middle of the page, as the page's one question.
  // It is the same composer either way, moved by the layout: what is open in it (the library, an
  // upload) and its focus stay when the first message sends it to the foot.
  const blank = (conversationId === null || chat.conversation.data !== undefined) && messages.length === 0 && !chat.draft && chat.reply === null;
  const composerBox = (
    <div className="space-y-2">
          {aboveComposer}
          {/* Used up altogether is said below, with the same ways on. */}
          {chat.error && !(chat.error === "credits_exhausted" && outOfCredits) && (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                {t(`error.${chat.error}` as never)}
                {chat.error === "credits_exhausted" && <CreditsWays account={account} />}
              </AlertDescription>
            </Alert>
          )}
          {replies === "closed" && (
            <Alert>
              <AlertDescription>{t("error.ai_chat_closed")}</AlertDescription>
            </Alert>
          )}
          {replies === "unavailable" && (
            <Alert>
              <AlertTitle>{t("chat.unavailable")}</AlertTitle>
              <AlertDescription>{t("chat.unavailable.detail")}</AlertDescription>
            </Alert>
          )}
          {replies === "open" && !access.briefReady && (
            <Alert>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                {t("error.brief_incomplete")}
                {account.role !== "member" && (
                  <Button asChild size="sm">
                    <Link to="/w/$workspaceId/brief" params={{ workspaceId }}>
                      {t("chat.prepare")}
                    </Link>
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          )}
          {replies === "open" && access.briefReady && outOfCredits && (
            <Alert>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                {t("chat.noCredits")}
                <CreditsWays account={account} />
              </AlertDescription>
            </Alert>
          )}
          <Composer
            inputRef={composer}
            text={text}
            onText={setText}
            pictures={pictures}
            onPictures={setPictures}
            attach={
              canWrite && access.pictures
                ? {
                    workspaceId,
                    max: access.maxPictures,
                    leftBytes: storageUse(account).leftBytes,
                    // The API's rule: the account's owner and admins upload; a member chooses from the files.
                    canUpload: account.role !== "member",
                  }
                : null
            }
            speak={canWrite && access.voice && canRecord()}
            workspaceId={workspaceId}
            disabled={!canWrite}
            busy={chat.busy}
            replying={chat.replying}
            stopping={chat.stopping}
            onSend={send}
            onStop={chat.stop}
          />
          <span id="chat-hint" className="sr-only">
            {t("chat.hint")}
          </span>
    </div>
  );

  return (
    <ReviewPlaceProvider value={place}>
    <section className={cn("relative flex min-h-96 min-w-0 flex-1 flex-col bg-card lg:min-h-0", blank && "overflow-y-auto")}>
        {/* relative: the labels kept for screen readers (sr-only) are placed inside this box. Without it they sit outside its scrolling, and the whole page grows as long as the conversation. */}
        <div ref={scroller} className={cn("relative px-4 lg:px-8", blank ? "mt-auto pt-6 pb-6" : "min-h-0 flex-1 overflow-y-auto py-6")} aria-live="polite">
          <div ref={log} className="mx-auto flex min-h-full max-w-3xl flex-col gap-6">
            {conversationId !== null && chat.conversation.isPending && <Loader className="my-auto" />}
            {chat.conversation.isError && (
              <Alert variant="destructive">
                <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                  {t("chat.loadFailed")}
                  <Button variant="outline" size="sm" onClick={() => void chat.conversation.refetch()}>
                    {t("chat.retry")}
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            {/* Messages older than CHAT_COMPACT_DAYS were folded into the summary and removed (ai-and-chat.md, Chats). */}
            {chat.conversation.data?.conversation.compactedAt && (
              <details className="rounded-xl border border-border bg-subtle px-4 py-3 text-sm">
                <summary className="cursor-pointer font-medium">
                  {t("chat.compacted", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(chat.conversation.data.conversation.compactedAt)) })}
                </summary>
                <p className="mt-2 whitespace-pre-line text-muted-foreground" dir="auto">
                  {chat.conversation.data.conversation.summary || t("chat.compacted.none")}
                </p>
              </details>
            )}
            {/* A chat with nothing in it yet opens like a blank page: the question, the composer under it, ways to start. */}
            {blank && (
              <div className="space-y-2 text-center">
                {/* The chat is where all work begins (decided 2026-12-24): said once, above the question. */}
                <p className="text-[13px] font-semibold text-brand-text">{t("chat.empty.eyebrow")}</p>
                <h2 className="font-display text-3xl font-semibold">{t("chat.empty.title")}</h2>
                <p className="mx-auto max-w-lg text-muted-foreground">{t("chat.empty.body")}</p>
              </div>
            )}
            {chat.above.map(show)}
            {/* The person's message shows at once; the saved one takes its place. */}
            {chat.draft && (
              <Bubble workspaceId={workspaceId} pictures={chat.draft.pictures}>
                {chat.draft.content}
              </Bubble>
            )}
            {chat.reply !== null && (
              <Reply
                voice={access.role}
                // What it is doing, under the words too: while it reads more, and while the work is written (the reply reads as whole, and its card is still to come).
                footer={(chat.activity || !chat.reply) && <Loader inline label={activityText(t, chat.activity ?? { step: "thinking" })} />}
              >
                {chat.reply ? <RichText picture={showPicture(workspaceId)}>{chat.reply}</RichText> : null}
              </Reply>
            )}
            {chat.below.map(show)}
            {canWrite && !chat.busy && !chat.draft && chat.reply === null && messages.at(-1)?.role === "assistant" && (
              <ReplyChoices choices={messages.at(-1)!.choices} label={t("chat.choices")} onPick={(choice) => chat.send(choice)} />
            )}
            {campaignId && !campaignShown && <WorkCard workspaceId={workspaceId} kind="campaign" id={campaignId} />}
            {/* What to do next about the work this chat started: once nothing is being written, so it never comes between a message and its reply. */}
            {canWrite && !blank && !chat.busy && !chat.draft && chat.reply === null && last?.role === "assistant" && (
              <FollowUp workspaceId={workspaceId} conversationId={conversationId} campaignId={campaignId} messages={messages} holds={holds} onShow={leadTo} onNext={(words) => chat.send(words)} />
            )}
            {/* Asking again sits right under what it is about: the person's own message (at its end), or the reply that failed. */}
            {(failedLast || unanswered) && !chat.busy && canWrite && (
              <div className={cn("-mt-4 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[13px]", unanswered && "justify-end")}>
                {unanswered && (
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <CircleAlert aria-hidden className="size-4 shrink-0 text-error" />
                    {t("chat.unanswered")}
                  </p>
                )}
                <Button variant="ghost" size="sm" className="text-brand-text" onClick={() => chat.retry()}>
                  <RotateCw aria-hidden />
                  {t("chat.retry")}
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="mx-auto w-full max-w-3xl px-4 pb-5 lg:px-8">{composerBox}</div>
        {blank && (
          <div className="mb-auto px-4 pb-8 lg:px-8">
            {canWrite && <Suggestions workspaceId={workspaceId} onPick={start} />}
            {canWrite && (
              <ul aria-label={t("chat.starters")} className="flex flex-wrap justify-center gap-2">
                {(["chat.starter.posts", "chat.starter.caption", "chat.starter.offer"] as const).map((key) => (
                  <li key={key}>
                    <Button variant="outline" size="sm" className="rounded-full font-medium" onClick={() => start(t(key))}>
                      {t(key)}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
    </section>
    </ReviewPlaceProvider>
  );
}

/** A picture the Team chat shows in a reply (`![what it shows](file:<id>)`): the workspace's file, opened large on a click. */
const showPicture = (workspaceId: string) => (fileId: string, alt: string) => <PictureTile workspaceId={workspaceId} fileId={fileId} name={alt || null} className="my-1 inline-block size-40 align-top" />;

function Message({
  voice,
  workspaceId,
  account,
  conversationId,
  message,
  held,
  newest,
  actions,
}: {
  voice: TeamChatRole | undefined;
  workspaceId: string;
  account: Account;
  conversationId: string | null;
  message: ChatMessage;
  /** The cards that wait for the reply to what was said after them, and the card each piece of work is in now, by id (thread-rules.ts). */
  held: ReadonlySet<string>;
  newest: ReadonlyMap<string, string>;
  actions?: ReactNode;
}) {
  const { t, locale } = useT();
  if (message.role === "user")
    return (
      <Bubble workspaceId={workspaceId} pictures={message.pictures} from={message.mine ? null : (message.authorName ?? t("chat.former"))}>
        {message.content}
      </Bubble>
    );
  return (
    <Reply
      voice={voice}
      // The work it proposes, each a card to confirm (ai-and-chat.md, Proposals).
      cards={
        conversationId !== null && message.proposals.length > 0
          ? message.proposals.map((proposal) => <ProposalCard key={proposal.id} workspaceId={workspaceId} conversationId={conversationId} proposal={proposal} account={account} held={held.has(proposal.id)} newest={newest} />)
          : null
      }
      footer={
        <>
          {message.status === "stopped" && (
            <p className="text-muted-foreground">{t("chat.stopped")}</p>
          )}
          {message.status === "failed" && <p className="text-error">{t(message.credits ? "chat.failed.charged" : "chat.failed")}</p>}
          <div className="-ms-2 flex flex-wrap items-center gap-1 text-muted-foreground">
            {message.status !== "failed" && message.content && <CopyReply text={message.content} />}
            {message.status !== "failed" && actions}
            {!!message.credits && <p className="ms-2 text-xs">{t("chat.credits", { count: formatNumber(message.credits, locale) })}</p>}
          </div>
        </>
      }
    >
      {message.content ? <RichText picture={showPicture(workspaceId)}>{message.content}</RichText> : null}
    </Reply>
  );
}

/** A person's message: the reader's own, or another person's of the workspace under their name (`from`). */
function Bubble({
  from = null,
  workspaceId,
  pictures = [],
  children,
}: {
  from?: string | null;
  workspaceId: string;
  pictures?: ChatPicture[];
  children: string;
}) {
  const { t } = useT();
  return (
    <div className="flex flex-col items-end gap-1">
      {from === null ? (
        <span className="sr-only">{t("chat.you")}</span>
      ) : (
        <span className="max-w-[85%] truncate text-xs text-muted-foreground">
          <bdi>{from}</bdi>
        </span>
      )}
      {pictures.length > 0 && (
        <ul
          aria-label={t("chat.pictures")}
          className="flex max-w-[85%] flex-wrap justify-end gap-2"
        >
          {pictures.map((picture, index) => (
            <li key={picture.fileId ?? `removed-${index}`}>
              <PictureTile
                workspaceId={workspaceId}
                fileId={picture.fileId}
                name={picture.name}
                className="size-24"
              />
            </li>
          ))}
        </ul>
      )}
      <p
        dir="auto"
        className="max-w-[85%] rounded-3xl rounded-ee-lg bg-subtle px-4 py-2.5 text-start whitespace-pre-wrap"
      >
        {children}
      </p>
    </div>
  );
}

/**
 * A reply, under the name and colour of the role that answers in the chat (team-roles.md, The registry);
 * "Your team" until the API has said which. It reads in its own direction (English inside the
 * Arabic dashboard, and the other way); what the dashboard says about it, in the page's.
 */
function Reply({ voice, children, cards, footer }: { voice: TeamChatRole | undefined; children: ReactNode; /** The work under the words: outside them, so a reply's text styles do not reach into a card. */ cards?: ReactNode; footer?: ReactNode }) {
  const { t } = useT();
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {voice ? <AgentAvatar id={voice} size={24} /> : <LogoTile size={24} decorative />}
        <span className="text-[13px] font-semibold">{voice ? t(`roles.${voice}.name`) : t("chat.team")}</span>
      </div>
      {children && (
        <div
          dir="auto"
          className={`chat-reply ${RICH_TEXT_CLASS}`}
        >
          {children}
        </div>
      )}
      {cards && <div className="space-y-3">{cards}</div>}
      {footer && <div className="space-y-2">{footer}</div>}
    </div>
  );
}

function Composer({
  inputRef,
  text,
  onText,
  pictures,
  onPictures,
  attach,
  speak,
  workspaceId,
  disabled,
  busy,
  replying,
  stopping,
  onSend,
  onStop,
}: {
  inputRef: React.Ref<HTMLTextAreaElement>;
  text: string;
  onText: Dispatch<SetStateAction<string>>;
  pictures: ChatPicture[];
  onPictures: (pictures: ChatPicture[]) => void;
  /** Pictures can be added: where from, and how many. Null: the composer takes text only. */
  attach: { workspaceId: string; max: number; leftBytes: number | null; canUpload: boolean } | null;
  /** The microphone is offered: a message can be spoken here. */
  speak: boolean;
  workspaceId: string;
  disabled: boolean;
  busy: boolean;
  /** A reply is being written: Stop takes the place of Send, and turns while it is heard. */
  replying: boolean;
  stopping: boolean;
  onSend: (content: string) => void;
  onStop: () => void;
}) {
  const { t } = useT();
  const setText = onText;
  const content = text.trim();
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const upload = useUploadPictures(attach?.workspaceId ?? "", attach?.leftBytes ?? null);
  // What was said goes into the box, for the person to read and send.
  const voice = useVoice(workspaceId, (spoken) => onText((written) => withSpoken(written, spoken)));
  const speaking = voice.seconds !== null || voice.waiting;
  const room = attach ? Math.max(0, attach.max - pictures.length) : 0;
  const add = (files: WorkspaceFile[]) => {
    const fresh = files.filter((file) => !pictures.some((picture) => picture.fileId === file.id));
    onPictures([
      ...pictures,
      ...fresh.slice(0, room).map((file) => ({ fileId: file.id, name: file.name })),
    ]);
  };
  /** Pictures pasted or dropped on the composer are saved to the workspace's files, then added. */
  const take = (files: File[]): boolean => {
    const taken = files.filter((file) => ACCEPTED_TYPES.photo.includes(file.type)).slice(0, room);
    if (!attach?.canUpload || disabled || taken.length === 0) return false;
    upload.send(taken, add);
    return true;
  };
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (take(Array.from(event.clipboardData.files))) event.preventDefault();
  };
  const droppable = !!attach?.canUpload && !disabled && room > 0;
  const onDrop = (event: DragEvent<HTMLFormElement>) => {
    if (!droppable) return;
    event.preventDefault();
    setDragging(false);
    take(Array.from(event.dataTransfer.files));
  };
  const submit = () => {
    if (!content || busy || disabled || upload.pending || speaking) return;
    onSend(content);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };
  return (
    <>
    <form
      className={cn(
        "flex flex-col rounded-3xl border border-input bg-card p-2 transition-[border-color,box-shadow]",
        "focus-within:border-primary focus-within:ring-4 focus-within:ring-focus",
        disabled && "bg-subtle",
        dragging && "border-primary bg-accent",
      )}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      onDragOver={(event) => {
        if (!droppable) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      {dragging && <p className="px-2 pt-1 text-[13px] font-semibold">{t("chat.pictures.drop")}</p>}
      {pictures.length > 0 && attach && (
        <ul aria-label={t("chat.pictures")} className="flex flex-wrap gap-2 px-1 pt-1">
          {pictures.map((picture) => (
            <li key={picture.fileId}>
              <PictureTile
                workspaceId={attach.workspaceId}
                fileId={picture.fileId}
                name={picture.name}
                onRemove={() => onPictures(pictures.filter((one) => one.fileId !== picture.fileId))}
              />
            </li>
          ))}
        </ul>
      )}
      {upload.pending && (
        <p role="status" className="px-2 text-[13px] font-semibold">
          {t("chat.pictures.uploading")}
        </p>
      )}
      {(upload.noSpace || upload.error != null) && (
        <p role="alert" className="px-2 text-[13px] font-semibold text-error">
          {upload.noSpace ? t("chat.pictures.noSpace") : t(errorKeyOf(upload.error))}
        </p>
      )}
      {voice.error && (
        <p role="alert" className="px-2 text-[13px] font-semibold text-error">
          {t(voice.error)}
        </p>
      )}
      <Textarea
        ref={inputRef}
        dir="auto"
        aria-label={t("chat.message")}
        aria-describedby="chat-hint"
        placeholder={t("chat.placeholder")}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        disabled={disabled}
        rows={1}
        maxLength={8000}
        className="max-h-60 min-h-10 resize-none border-0 bg-transparent px-2.5 py-2 shadow-none focus-visible:border-0 focus-visible:shadow-none focus-visible:ring-0 disabled:bg-transparent"
      />
      {/* The tools under the writing: what to add at the start, sending at the end. */}
      <div className="flex items-center justify-between gap-2">
        {attach ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" size="icon-sm" variant="ghost" className="rounded-full text-muted-foreground" disabled={disabled || busy} aria-label={t("library.open")} onClick={() => setLibraryOpen(true)}>
                <ImagePlus aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("library.open")}</TooltipContent>
          </Tooltip>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1">
        {speak && !replying && <VoiceButton voice={voice} disabled={disabled || busy} />}
        {replying ? (
          <Button type="button" size="icon-sm" variant="dark" className="rounded-full" loading={stopping} onClick={onStop} aria-label={t("chat.stop")}>
            <Square aria-hidden className="size-3 fill-current" />
          </Button>
        ) : (
          <Button type="submit" size="icon-sm" className="rounded-full" disabled={disabled || busy || !content || upload.pending || speaking} aria-label={t("chat.send")}>
            <ArrowUp aria-hidden />
          </Button>
        )}
        </div>
      </div>
    </form>
    {attach && (
      <FileLibraryDialog
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        workspaceId={attach.workspaceId}
        max={room}
        alreadyAdded={pictures.flatMap((picture) => (picture.fileId ? [picture.fileId] : []))}
        leftBytes={attach.leftBytes}
        onAdd={add}
      />
    )}
    </>
  );
}
