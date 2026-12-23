import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { ChatComposer } from "@orvistra/ui/app/chat-composer";
import { Loader } from "@orvistra/ui/app/loader";
import { cn } from "@orvistra/ui/lib/utils";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { useStickToBottom } from "@orvistra/ui/lib/use-stick-to-bottom";
import { chatPictureUrl } from "../../shared/inbox.service";
import { formatWhen } from "../../shared/message-rules";
import { ReachLinks } from "../../shared/reach-links";
import type { useChats } from "./use-chats";

/** A line's length. Mirrors the API's `CHAT_BOUNDS.line`. */
const LINE_MAX = 1000;

/** One chat, open: its lines with their pictures, how to reach the shopper, an answer, and closing it. UI only; see useChats. */
export function ChatThread({ workspaceId, chats, backLink }: { workspaceId: string; chats: ReturnType<typeof useChats>; backLink: ReactNode }) {
  const { t, locale } = useT();
  const { chat, reply, close } = chats;
  const { scroller, content, follow } = useStickToBottom<HTMLDivElement, HTMLOListElement>();

  if (chat.isPending)
    return (
      <div className="flex min-h-96 items-center justify-center rounded-2xl border">
        <Loader />
      </div>
    );
  if (chat.isError) {
    const gone = chat.error instanceof ApiError && chat.error.status === 404;
    return (
      <Alert variant={gone ? "default" : "destructive"}>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>{gone ? t("inbox.chat.notFound") : `${t("inbox.chat.loadFailed")} ${t(errorKeyOf(chat.error))}`}</span>
          {gone ? backLink : <Button variant="outline" size="sm" onClick={() => void chat.refetch()}>{t("common.retry")}</Button>}
        </AlertDescription>
      </Alert>
    );
  }

  const open = chat.data;
  const closed = open.status === "closed";

  return (
    <div className="flex max-h-[calc(100dvh-14rem)] min-h-96 flex-col rounded-2xl border">
      <div className="space-y-2 border-b p-4">
        <div className="md:hidden">{backLink}</div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h2 className="text-lg font-semibold">{open.name ?? t("inbox.chats.shopper")}</h2>
          {open.email && <span dir="ltr" className="text-[13px] text-muted-foreground">{open.email}</span>}
          {open.phone && <span dir="ltr" className="text-[13px] text-muted-foreground">{open.phone}</span>}
          {!closed && (
            <Button className="ms-auto" variant="ghost" size="sm" loading={close.isPending} onClick={() => close.mutate()}>
              {t("inbox.chat.close")}
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {open.email || open.phone ? <ReachLinks email={open.email} phone={open.phone} /> : <span className="text-[13px] text-muted-foreground">{t("inbox.chat.noReach")}</span>}
        </div>
        {close.isError && <p role="alert" className="text-[13px] font-semibold text-error">{t("inbox.chat.close.failed", { reason: t(errorKeyOf(close.error)) })}</p>}
      </div>

      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto p-4">
        <ol ref={content} className="space-y-3">
          {open.lines.map((line) => {
            const mine = line.author === "merchant";
            return (
              <li key={line.id} className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start")}>
                <span className="text-[13px] text-muted-foreground">
                  {mine ? (line.userName ?? t("inbox.chat.team")) : (open.name ?? t("inbox.chats.shopper"))} · <span className="tabular-nums">{formatWhen(line.createdAt, locale)}</span>
                </span>
                <div className={cn("max-w-[85%] space-y-2 rounded-xl px-3 py-2", mine ? "bg-primary text-primary-foreground" : "bg-subtle")}>
                  {line.pictureId && (
                    <a href={chatPictureUrl(workspaceId, line.pictureId, false)} target="_blank" rel="noopener noreferrer" aria-label={t("inbox.chat.openPicture")} className="block">
                      <img src={chatPictureUrl(workspaceId, line.pictureId)} alt={t("inbox.chat.pictureAlt")} width={240} height={240} className="h-auto max-h-60 w-full rounded-lg object-cover" />
                    </a>
                  )}
                  {line.body && <p className="break-words whitespace-pre-wrap">{line.body}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {closed ? (
        <p className="border-t p-4 text-muted-foreground">{t("inbox.chat.closedNote")}</p>
      ) : (
        <div className="border-t p-4">
          <ChatComposer
            id="chat-reply"
            label={t("inbox.chat.reply.label")}
            sendLabel={t("inbox.chat.reply.send")}
            maxLength={LINE_MAX}
            pending={reply.isPending}
            error={reply.isError ? t("inbox.chat.reply.failed", { reason: t(errorKeyOf(reply.error)) }) : null}
            onSend={(line) => reply.mutateAsync(line).then(follow)}
          />
        </div>
      )}
    </div>
  );
}
