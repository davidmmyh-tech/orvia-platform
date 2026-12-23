import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { ImageIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { cn } from "@orvistra/ui/lib/utils";
import { formatWhen } from "../../shared/message-rules";
import type { StoreChatSummary } from "../../shared/inbox.service";
import { ChatThread } from "./chat-thread";
import { useChats } from "./use-chats";

/**
 * A store's live chats (sites/messages.md), for anyone in the workspace: the list beside the chat
 * that is open (one at a time on a phone). Links come from the route; UI only, see useChats.
 */
export function ChatsPage({
  workspaceId,
  workspaceName,
  chatId,
  settings,
  tabs,
  chatLink,
  backLink,
  websiteLink,
}: {
  workspaceId: string;
  workspaceName: string;
  chatId: string | undefined;
  /** The chat settings' button and dialog. */
  settings: ReactNode;
  tabs: ReactNode;
  chatLink: (chat: StoreChatSummary, children: ReactNode, className: string) => ReactNode;
  backLink: (label: string) => ReactNode;
  websiteLink?: (label: string) => ReactNode;
}) {
  const { t, locale } = useT();
  const chats = useChats(workspaceId, chatId);
  const { list } = chats;
  const notSetUp = list.error instanceof ApiError && list.error.errorCode === "store_not_set_up";
  const enabled = chats.settings.data?.enabled;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("inbox.title")}</h1>
        <p className="font-medium">{t("inbox.in", { workspace: workspaceName })}</p>
        {tabs}
        <p className="max-w-prose text-muted-foreground">{t("inbox.chats.intro")}</p>
      </header>

      {notSetUp ? (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("inbox.notSetUp")}</span>
            {websiteLink?.(t("inbox.notSetUp.link"))}
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            {/* Keeps its place while the settings load, so nothing moves when they come. */}
            <Badge variant={enabled ? "ok" : "off"} className={cn(enabled === undefined && "invisible")}>
              {t(enabled ? "inbox.chats.state.on" : "inbox.chats.state.off")}
            </Badge>
            <div className="ms-auto">
              {settings}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-[minmax(16rem,22rem)_1fr]">
            <section aria-label={t("inbox.tabs.chats")} className={cn("min-w-0", chatId && "hidden md:block")}>
              {list.isPending ? (
                <div className="flex min-h-60 items-center justify-center rounded-2xl border">
                  <Loader />
                </div>
              ) : list.isError ? (
                <Alert variant="destructive">
                  <AlertDescription className="flex flex-wrap items-center gap-3">
                    <span>
                      {t("inbox.chats.loadFailed")} {t(errorKeyOf(list.error))}
                    </span>
                    <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
                      {t("common.retry")}
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : list.data.length === 0 ? (
                <p className="rounded-2xl border p-6 text-muted-foreground">{t(enabled ? "inbox.chats.empty.on" : "inbox.chats.empty.off")}</p>
              ) : (
                <ul className="divide-y overflow-hidden rounded-2xl border">
                  {list.data.map((item) => (
                    <li key={item.id}>
                      {chatLink(
                        item,
                        <>
                          <span className="flex items-center gap-2">
                            <span className={cn("min-w-0 flex-1 truncate", item.unread && "font-semibold")}>{item.name ?? t("inbox.chats.shopper")}</span>
                            {item.unanswered ? <Badge variant="warn">{t("inbox.chats.unanswered")}</Badge> : item.unread ? <Badge variant="info">{t("inbox.chats.unread")}</Badge> : null}
                            {item.status === "closed" && <Badge variant="off">{t("inbox.chats.closed")}</Badge>}
                          </span>
                          <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                            <span className="flex min-w-0 flex-1 items-center gap-1 truncate">
                              {item.lastLinePicture && <ImageIcon aria-label={t("inbox.chats.picture")} className="size-4 shrink-0" />}
                              <span className="truncate">{item.lastLine}</span>
                            </span>
                            <span className="shrink-0 tabular-nums">{formatWhen(item.lastLineAt, locale)}</span>
                          </span>
                        </>,
                        cn("flex flex-col gap-1 px-4 py-3 hover:bg-subtle focus-visible:bg-subtle", item.id === chatId && "bg-subtle"),
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label={t("inbox.tabs.chats")} className={cn("min-w-0", !chatId && "hidden md:block")}>
              {chatId ? (
                <ChatThread workspaceId={workspaceId} chats={chats} backLink={backLink(t("inbox.chats.back"))} />
              ) : (
                <p className="flex min-h-60 items-center justify-center rounded-2xl border p-6 text-center text-muted-foreground">{t("inbox.chats.pick")}</p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
