import { errorKeyOf } from "@orvia/api-client/form";
import { LogoTile } from "@orvia/brand";
import { formatNumber } from "@orvia/content";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvia/ui/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@orvia/ui/ui/dropdown-menu";
import { Textarea } from "@orvia/ui/ui/textarea";
import { cn } from "@orvia/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArrowUp, History, ImagePlus, MessageSquarePlus, Square, Trash2 } from "lucide-react";
import {
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import Markdown from "react-markdown";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import type { WorkspaceFile } from "@/lib/files/files.service";
import { PictureTile } from "@/lib/files/picture-tile";
import { ACCEPTED_TYPES } from "@/lib/files/upload-rules";
import { useUploadPictures } from "@/lib/files/use-file-library";
import { useT } from "@/lib/i18n";
import { creditsLeft, storageUse } from "@/lib/limits";
import type { Me } from "@/lib/session";
import type { ChatMessage, ChatPicture } from "../../shared/chat.service";
import { useChat } from "./use-chat";

type Account = Me["accounts"][number];

/**
 * The workspace chat (ai-and-chat.md), laid out like the usual chat tools and edge to edge in the
 * shell (`flush`): conversations in a second side bar (a menu on a phone), the open one on the
 * page's ground, the composer at the foot. UI only; see useChat.
 */
export function ChatPage({
  workspaceId,
  conversationId,
  account,
  replyActions,
}: {
  workspaceId: string;
  conversationId: string | null;
  account: Account;
  /** What a person can do with a saved reply, shown under it (rating it: reply-feedback). */
  replyActions?: (message: ChatMessage, conversationId: string) => ReactNode;
}) {
  const { t } = useT();
  const chat = useChat(workspaceId, conversationId);
  // What is being written; a starter fills it, and the person sends it when it reads right.
  const [text, setText] = useState("");
  // The pictures added to the message being written: files of the workspace, by id.
  const [pictures, setPictures] = useState<ChatPicture[]>([]);
  const composer = useRef<HTMLTextAreaElement>(null);
  const start = (starter: string) => {
    setText(starter);
    composer.current?.focus();
  };
  const conversations = chat.list.data?.conversations ?? [];
  const replies = chat.list.data?.replies;
  const left = creditsLeft(account);
  const outOfCredits = left === 0;
  const canWrite = replies === "open" && !outOfCredits;
  const send = (content: string) => {
    const sent = pictures;
    setText("");
    setPictures([]);
    // A message the API refused comes back to the composer as it was written.
    chat.send(content, sent, (taken) => {
      if (taken) return;
      setText(content);
      setPictures(sent);
    });
  };
  const messages = conversationId ? (chat.conversation.data?.messages ?? []) : [];
  const last = messages.at(-1);
  const failedLast = last?.role === "assistant" && last.status === "failed";
  // The person's message shows at once; the saved one takes its place once it is read back.
  // Saved when it is the last message, or the one before its reply.
  const draftSaved = messages
    .slice(-2)
    .some((m) => m.role === "user" && m.content === chat.draft?.content);

  return (
    <div className="flex min-h-96 flex-1 lg:min-h-0">
      <aside className="hidden w-64 shrink-0 flex-col gap-3 border-e bg-card p-3 md:flex">
        <Button asChild variant="outline" className="justify-start">
          <Link to="/w/$workspaceId/chat" params={{ workspaceId }} search={{}}>
            <MessageSquarePlus aria-hidden />
            {t("chat.new")}
          </Link>
        </Button>
        <nav aria-label={t("chat.conversations")} className="min-h-0 flex-1 overflow-y-auto">
          <p className="px-3 pb-1 text-[13px] font-medium text-muted-foreground">
            {t("chat.conversations")}
          </p>
          {chat.list.data && conversations.length === 0 && (
            <p className="px-3 py-1 text-[13px] text-muted-foreground">{t("chat.none")}</p>
          )}
          <ul className="space-y-0.5">
            {conversations.map((c) => (
              <li key={c.id}>
                <Link
                  to="/w/$workspaceId/chat"
                  params={{ workspaceId }}
                  search={{ c: c.id }}
                  aria-current={c.id === conversationId ? "page" : undefined}
                  title={c.title}
                  className={cn(
                    "flex min-h-10 items-center rounded-lg px-3 text-sm text-muted-foreground outline-none hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary",
                    c.id === conversationId &&
                      "bg-nav-active font-medium text-nav-active-foreground hover:bg-nav-active hover:text-nav-active-foreground",
                  )}
                >
                  <span className="truncate" dir="auto">
                    {c.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-14 items-center justify-between gap-2 border-b px-4 lg:px-8">
          <h1 className="truncate text-base font-semibold" dir="auto">
            {chat.conversation.data?.conversation.title ?? t("chat.title")}
          </h1>
          <div className="flex shrink-0 items-center gap-1">
            {/* On a phone the side list is a menu, and a new chat an icon, so the title keeps its room. */}
            {conversations.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="md:hidden"
                    aria-label={t("chat.conversations")}
                  >
                    <History aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="max-h-80 w-72 max-w-[calc(100vw-2rem)] overflow-y-auto"
                >
                  {conversations.map((c) => (
                    <DropdownMenuItem key={c.id} asChild>
                      <Link
                        to="/w/$workspaceId/chat"
                        params={{ workspaceId }}
                        search={{ c: c.id }}
                        className={cn(c.id === conversationId && "font-semibold text-brand-text")}
                      >
                        <span className="truncate" dir="auto">
                          {c.title}
                        </span>
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button
              asChild
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              aria-label={t("chat.new")}
            >
              <Link to="/w/$workspaceId/chat" params={{ workspaceId }} search={{}}>
                <MessageSquarePlus aria-hidden />
              </Link>
            </Button>
            {conversationId && chat.conversation.data && (
              <DeleteConversation onDelete={() => chat.remove.mutate(conversationId)} />
            )}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 lg:px-8" aria-live="polite">
          <div className="mx-auto flex min-h-full max-w-3xl flex-col gap-6">
            {conversationId && chat.conversation.isError && (
              <p className="text-muted-foreground">{t("chat.notFound")}</p>
            )}
            {!conversationId && !chat.draft && (
              <div className="my-auto flex flex-col items-center gap-3 py-8 text-center">
                <LogoTile size={44} decorative />
                <h2 className="font-display text-2xl font-semibold">{t("chat.empty.title")}</h2>
                <p className="max-w-md text-muted-foreground">{t("chat.empty.body")}</p>
                {canWrite && (
                  <ul
                    aria-label={t("chat.starters")}
                    className="mt-2 flex flex-wrap justify-center gap-2"
                  >
                    {(
                      ["chat.starter.posts", "chat.starter.caption", "chat.starter.offer"] as const
                    ).map((key) => (
                      <li key={key}>
                        <Button variant="outline" size="sm" onClick={() => start(t(key))}>
                          {t(key)}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {messages.map((m) => (
              <Message
                key={m.id}
                workspaceId={workspaceId}
                message={m}
                actions={conversationId ? replyActions?.(m, conversationId) : undefined}
              />
            ))}
            {chat.draft && !draftSaved && (
              <Bubble mine workspaceId={workspaceId} pictures={chat.draft.pictures}>
                {chat.draft.content}
              </Bubble>
            )}
            {chat.reply !== null && !messages.some((m) => m.id === chat.savedId) && (
              <Reply
                footer={!chat.reply && <p className="text-muted-foreground">{t("chat.writing")}</p>}
              >
                {chat.reply ? <Markdown>{chat.reply}</Markdown> : null}
              </Reply>
            )}
            {failedLast && !chat.busy && canWrite && (
              <div>
                <Button variant="outline" size="sm" onClick={() => chat.retry()}>
                  {t("chat.retry")}
                </Button>
              </div>
            )}
            <ScrollAnchor
              watch={`${messages.length}:${chat.reply?.length ?? 0}:${chat.draft ? 1 : 0}`}
            />
          </div>
        </div>

        <div className="mx-auto w-full max-w-3xl space-y-2 px-4 pb-5 lg:px-8">
          {chat.error && (
            <Alert variant="destructive">
              <AlertDescription>{t(`error.${chat.error}` as never)}</AlertDescription>
            </Alert>
          )}
          {replies === "closed" && (
            <Alert>
              <AlertDescription>{t("error.ai_chat_closed")}</AlertDescription>
            </Alert>
          )}
          {replies === "unavailable" && (
            <Alert>
              <AlertDescription>{t("chat.unavailable")}</AlertDescription>
            </Alert>
          )}
          {replies === "open" && outOfCredits && (
            <Alert>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                {t("chat.noCredits")}
                {account.role === "owner" && (
                  <Button asChild size="sm">
                    <Link
                      to="/accounts/$accountId/billing"
                      params={{ accountId: account.id }}
                      search={{ buy: "aiCredits" }}
                    >
                      {t("chat.buy")}
                    </Link>
                  </Button>
                )}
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
              canWrite && chat.list.data?.pictures
                ? {
                    workspaceId,
                    max: chat.list.data.maxPictures,
                    leftBytes: storageUse(account).leftBytes,
                    // The API's rule: the account's owner and admins upload; a member chooses from the files.
                    canUpload: account.role !== "member",
                  }
                : null
            }
            disabled={!canWrite}
            busy={chat.busy}
            streaming={chat.streaming}
            onSend={send}
            onStop={chat.stop}
          />
        </div>
      </section>
    </div>
  );
}

function Message({
  workspaceId,
  message,
  actions,
}: {
  workspaceId: string;
  message: ChatMessage;
  actions?: ReactNode;
}) {
  const { t, locale } = useT();
  if (message.role === "user")
    return (
      <Bubble mine workspaceId={workspaceId} pictures={message.pictures}>
        {message.content}
      </Bubble>
    );
  return (
    <Reply
      footer={
        <>
          {message.status === "stopped" && (
            <p className="text-muted-foreground">{t("chat.stopped")}</p>
          )}
          {message.status === "failed" && <p className="text-error">{t("chat.failed")}</p>}
          {!!message.credits && (
            <p className="text-[13px] text-muted-foreground">
              {t("chat.credits", { count: formatNumber(message.credits, locale) })}
            </p>
          )}
          {message.status !== "failed" && actions}
        </>
      }
    >
      {message.content ? <Markdown>{message.content}</Markdown> : null}
    </Reply>
  );
}

function Bubble({
  mine,
  workspaceId,
  pictures = [],
  children,
}: {
  mine?: boolean;
  workspaceId: string;
  pictures?: ChatPicture[];
  children: string;
}) {
  const { t } = useT();
  return (
    <div className={cn("flex flex-col gap-1", mine && "items-end")}>
      <span className="sr-only">{t("chat.you")}</span>
      {pictures.length > 0 && (
        <ul
          aria-label={t("chat.pictures")}
          className={cn("flex max-w-[85%] flex-wrap gap-2", mine && "justify-end")}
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
        className="max-w-[85%] rounded-2xl border bg-card px-4 py-2.5 text-start whitespace-pre-wrap"
      >
        {children}
      </p>
    </div>
  );
}

/** A reply reads in its own direction (English inside the Arabic dashboard, and the other way); what the dashboard says about it, in the page's. */
function Reply({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const { t } = useT();
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <LogoTile size={24} decorative />
        <span className="text-[13px] font-semibold">{t("chat.team")}</span>
      </div>
      {children && (
        <div
          dir="auto"
          className="chat-reply space-y-3 text-start leading-relaxed [&_li]:ms-5 [&_ol]:list-decimal [&_ul]:list-disc [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:text-base [&_h3]:font-semibold [&_a]:text-brand-text [&_a]:underline [&_code]:rounded-md [&_code]:bg-subtle [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[13px] [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-subtle [&_pre]:p-3 [&_pre]:[direction:ltr] [&_pre_code]:p-0"
        >
          {children}
        </div>
      )}
      {footer && <div className="space-y-2">{footer}</div>}
    </div>
  );
}

/** Keeps the newest message in view as the conversation grows. */
function ScrollAnchor({ watch }: { watch: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: "end" });
  }, [watch]);
  return <div ref={ref} />;
}

function Composer({
  inputRef,
  text,
  onText,
  pictures,
  onPictures,
  attach,
  disabled,
  busy,
  streaming,
  onSend,
  onStop,
}: {
  inputRef: React.Ref<HTMLTextAreaElement>;
  text: string;
  onText: (text: string) => void;
  pictures: ChatPicture[];
  onPictures: (pictures: ChatPicture[]) => void;
  /** Pictures can be added: where from, and how many. Null: the composer takes text only. */
  attach: { workspaceId: string; max: number; leftBytes: number | null; canUpload: boolean } | null;
  disabled: boolean;
  busy: boolean;
  streaming: boolean;
  onSend: (content: string) => void;
  onStop: () => void;
}) {
  const { t } = useT();
  const setText = onText;
  const content = text.trim();
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const upload = useUploadPictures(attach?.workspaceId ?? "", attach?.leftBytes ?? null);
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
    if (!content || busy || disabled || upload.pending) return;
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
        "flex flex-col gap-2 rounded-2xl border border-input bg-card p-2 transition-[border-color,box-shadow]",
        "focus-within:border-primary focus-within:inset-ring-1 focus-within:inset-ring-primary focus-within:ring-4 focus-within:ring-focus",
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
      <div className="flex items-end gap-2">
      {attach && (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={disabled || busy}
          aria-label={t("library.open")}
          onClick={() => setLibraryOpen(true)}
        >
          <ImagePlus aria-hidden />
        </Button>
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
        className="max-h-48 min-h-11 resize-none border-0 bg-transparent py-2.5 shadow-none focus-visible:border-0 focus-visible:shadow-none disabled:bg-transparent"
      />
      <span id="chat-hint" className="sr-only">
        {t("chat.hint")}
      </span>
      {streaming ? (
        <Button
          type="button"
          size="icon"
          variant="outline"
          onClick={onStop}
          aria-label={t("chat.stop")}
        >
          <Square aria-hidden className="fill-current" />
        </Button>
      ) : (
        <Button
          type="submit"
          size="icon"
          disabled={disabled || busy || !content || upload.pending}
          aria-label={t("chat.send")}
        >
          <ArrowUp aria-hidden />
        </Button>
      )}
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

function DeleteConversation({ onDelete }: { onDelete: () => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t("chat.delete")}>
          <Trash2 aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("chat.delete.title")}</DialogTitle>
          <DialogDescription>{t("chat.delete.body")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("chat.cancel")}</Button>
          </DialogClose>
          <Button
            variant="destructive"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            {t("chat.delete.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
