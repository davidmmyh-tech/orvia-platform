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
import { Textarea } from "@orvia/ui/ui/textarea";
import { cn } from "@orvia/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArrowUp, MessageSquarePlus, Square, Trash2 } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { useT } from "@/lib/i18n";
import { creditsLeft } from "@/lib/limits";
import type { Me } from "@/lib/session";
import type { ChatMessage } from "../../shared/chat.service";
import { useChat } from "./use-chat";

type Account = Me["accounts"][number];

/**
 * The workspace chat (ai-and-chat.md), laid out like the usual chat tools: conversations on the
 * side, the open one in the middle, the composer at the foot. UI only; see useChat.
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
  const replies = chat.list.data?.replies;
  const left = creditsLeft(account);
  const outOfCredits = left === 0;
  const canWrite = replies === "open" && !outOfCredits;
  const messages = conversationId ? (chat.conversation.data?.messages ?? []) : [];
  const last = messages.at(-1);
  const failedLast = last?.role === "assistant" && last.status === "failed";
  // The person's message shows at once; the saved one takes its place once it is read back.
  // Saved when it is the last message, or the one before its reply.
  const draftSaved = messages
    .slice(-2)
    .some((m) => m.role === "user" && m.content === chat.draft?.content);

  return (
    <div className="-my-2 flex h-[calc(100dvh-8rem)] min-h-96 gap-4">
      <aside className="hidden w-60 shrink-0 flex-col gap-2 md:flex">
        <Button asChild variant="outline" className="justify-start">
          <Link to="/w/$workspaceId/chat" params={{ workspaceId }} search={{}}>
            <MessageSquarePlus aria-hidden />
            {t("chat.new")}
          </Link>
        </Button>
        <nav aria-label={t("chat.conversations")} className="min-h-0 flex-1 overflow-y-auto">
          {chat.list.data?.conversations.length === 0 && (
            <p className="px-2 py-1 text-[13px] text-muted-foreground">{t("chat.none")}</p>
          )}
          <ul className="space-y-0.5">
            {chat.list.data?.conversations.map((c) => (
              <li key={c.id}>
                <Link
                  to="/w/$workspaceId/chat"
                  params={{ workspaceId }}
                  search={{ c: c.id }}
                  aria-current={c.id === conversationId ? "page" : undefined}
                  className={cn(
                    "block truncate rounded-md px-2 py-1.5 text-sm hover:bg-subtle",
                    c.id === conversationId && "bg-subtle font-medium",
                  )}
                >
                  {c.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 border-b pb-2">
          <h1 className="truncate font-semibold">
            {chat.conversation.data?.conversation.title ?? t("chat.title")}
          </h1>
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="sm" className="md:hidden">
              <Link to="/w/$workspaceId/chat" params={{ workspaceId }} search={{}}>
                <MessageSquarePlus aria-hidden />
                {t("chat.new")}
              </Link>
            </Button>
            {conversationId && chat.conversation.data && (
              <DeleteConversation onDelete={() => chat.remove.mutate(conversationId)} />
            )}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto py-4" aria-live="polite">
          <div className="mx-auto flex max-w-3xl flex-col gap-5 px-1">
            {conversationId && chat.conversation.isError && (
              <p className="text-muted-foreground">{t("chat.notFound")}</p>
            )}
            {!conversationId && !chat.draft && (
              <div className="py-16 text-center">
                <h2 className="font-display text-2xl font-semibold">{t("chat.empty.title")}</h2>
                <p className="mt-2 text-muted-foreground">{t("chat.empty.body")}</p>
              </div>
            )}
            {messages.map((m) => (
              <Message
                key={m.id}
                message={m}
                actions={conversationId ? replyActions?.(m, conversationId) : undefined}
              />
            ))}
            {chat.draft && !draftSaved && <Bubble mine>{chat.draft.content}</Bubble>}
            {chat.reply !== null && !messages.some((m) => m.id === chat.savedId) && (
              <Reply>
                {chat.reply ? (
                  <Markdown>{chat.reply}</Markdown>
                ) : (
                  <p className="text-muted-foreground">{t("chat.writing")}</p>
                )}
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

        <div className="mx-auto w-full max-w-3xl space-y-2">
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
            disabled={!canWrite}
            busy={chat.busy}
            streaming={chat.streaming}
            onSend={chat.send}
            onStop={chat.stop}
          />
        </div>
      </section>
    </div>
  );
}

function Message({ message, actions }: { message: ChatMessage; actions?: ReactNode }) {
  const { t, locale } = useT();
  if (message.role === "user") return <Bubble mine>{message.content}</Bubble>;
  return (
    <Reply>
      {message.content && <Markdown>{message.content}</Markdown>}
      {message.status === "stopped" && <p className="text-muted-foreground">{t("chat.stopped")}</p>}
      {message.status === "failed" && <p className="text-error">{t("chat.failed")}</p>}
      {!!message.credits && (
        <p className="mt-1 text-xs text-muted-foreground">
          {t("chat.credits", { count: formatNumber(message.credits, locale) })}
        </p>
      )}
      {message.status !== "failed" && actions}
    </Reply>
  );
}

function Bubble({ mine, children }: { mine?: boolean; children: string }) {
  const { t } = useT();
  return (
    <div className={cn("flex flex-col gap-1", mine && "items-end")}>
      <span className="sr-only">{t("chat.you")}</span>
      <p className="max-w-[85%] rounded-2xl bg-subtle px-4 py-2.5 whitespace-pre-wrap">
        {children}
      </p>
    </div>
  );
}

function Reply({ children }: { children: React.ReactNode }) {
  const { t } = useT();
  return (
    <div className="space-y-1">
      <span className="text-[13px] font-semibold">{t("chat.team")}</span>
      <div className="chat-reply space-y-3 leading-relaxed [&_li]:ms-5 [&_ol]:list-decimal [&_ul]:list-disc [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_code]:rounded [&_code]:bg-subtle [&_code]:px-1 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-subtle [&_pre]:p-3">
        {children}
      </div>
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
  disabled,
  busy,
  streaming,
  onSend,
  onStop,
}: {
  disabled: boolean;
  busy: boolean;
  streaming: boolean;
  onSend: (content: string) => void;
  onStop: () => void;
}) {
  const { t } = useT();
  const [text, setText] = useState("");
  const content = text.trim();
  const submit = () => {
    if (!content || busy || disabled) return;
    onSend(content);
    setText("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };
  return (
    <form
      className="flex items-end gap-2 rounded-2xl border bg-card p-2 focus-within:ring-2 focus-within:ring-ring"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Textarea
        aria-label={t("chat.message")}
        aria-describedby="chat-hint"
        placeholder={t("chat.placeholder")}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        disabled={disabled}
        rows={1}
        maxLength={8000}
        className="max-h-48 min-h-10 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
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
          disabled={disabled || busy || !content}
          aria-label={t("chat.send")}
        >
          <ArrowUp aria-hidden />
        </Button>
      )}
    </form>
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
