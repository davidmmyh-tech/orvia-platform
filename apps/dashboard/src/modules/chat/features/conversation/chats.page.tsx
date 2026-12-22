import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { cn } from "@orvistra/ui/lib/utils";
import { ChevronLeft, MessageSquarePlus, Search } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import type { Me } from "@/lib/session";
import type { ChatMessage } from "../../shared/chat.service";
import { ChatPage } from "./chat.page";
import { ChatActions } from "./chat-actions";
import { useChats } from "./use-chats";

type Account = Me["accounts"][number];

/**
 * The chat with your Team lead (ai-and-chat.md, Chats): the workspace's chats beside the open one.
 * `open` is the chat in the address; null shows a new one, started by its first message. On a
 * phone one of the two shows at a time. UI only; see useChats.
 */
export function ChatsPage({
  workspaceId,
  account,
  open,
  onOpen,
  replyActions,
}: {
  workspaceId: string;
  account: Account;
  open: string | null;
  /** Show this chat (null: a new one). `started`: it is the new one just started here, so nothing reloads. */
  onOpen: (id: string | null, started?: boolean) => void;
  replyActions?: (message: ChatMessage, conversationId: string) => ReactNode;
}) {
  const { t, locale } = useT();
  const chats = useChats(workspaceId);
  // A chat started here keeps its page while its first answer streams: only choosing another starts a new one.
  const [started, setStarted] = useState<string | null>(null);
  const [listOnPhone, setListOnPhone] = useState(open === null);
  // Each new chat is a page of its own; it keeps that page once the first message gives it an id.
  const [fresh, setFresh] = useState(0);
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  const show = (id: string | null) => {
    setStarted(null);
    if (id === null) setFresh((n) => n + 1);
    setListOnPhone(false);
    onOpen(id);
  };

  return (
    <div className="flex min-h-0 flex-1">
      <aside aria-label={t("chat.list.title")} className={cn("w-full shrink-0 flex-col border-e border-border bg-card lg:flex lg:w-80", listOnPhone ? "flex" : "hidden")}>
        <div className="space-y-3 border-b border-border p-4">
          <Button className="w-full" onClick={() => show(null)}>
            <MessageSquarePlus aria-hidden />
            {t("chat.list.new")}
          </Button>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={chats.search} onChange={(event) => chats.setSearch(event.target.value)} placeholder={t("chat.list.search")} aria-label={t("chat.list.search")} className="ps-9" />
          </div>
        </div>
        <div className="relative min-h-0 flex-1 overflow-y-auto p-2">
          {chats.list.isPending ? (
            <Loader className="mt-8" label={t("chat.list.loading")} />
          ) : chats.list.isError ? (
            <Alert variant="destructive" className="m-2">
              <AlertDescription className="space-y-2">
                <p>
                  {t("chat.list.failed")} {t(errorKeyOf(chats.list.error))}
                </p>
                <Button variant="outline" size="sm" onClick={() => void chats.list.refetch()}>
                  {t("chat.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : chats.items.length === 0 ? (
            <div className="space-y-2 p-4 text-center text-sm text-muted-foreground">
              <p>{t(chats.searching ? "chat.list.noMatch" : "chat.list.empty")}</p>
              {chats.searching && (
                <Button variant="outline" size="sm" onClick={() => chats.setSearch("")}>
                  {t("chat.list.clear")}
                </Button>
              )}
            </div>
          ) : (
            <ul className="space-y-1">
              {chats.items.map((chat) => (
                <li key={chat.id} className={cn("group flex items-center gap-1 rounded-lg pe-1 hover:bg-subtle", chat.id === open && "bg-subtle")}>
                  <button type="button" aria-current={chat.id === open ? "page" : undefined} onClick={() => show(chat.id)} className="min-w-0 flex-1 space-y-0.5 rounded-lg px-3 py-2.5 text-start focus-visible:outline-2 focus-visible:outline-primary">
                    <span className="block truncate text-sm font-medium">{chat.title}</span>
                    <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                      {day.format(new Date(chat.updatedAt))}
                      {chat.campaignId && <Badge variant="off">{t("chat.list.campaign")}</Badge>}
                    </span>
                  </button>
                  {chat.canEdit && <ChatActions chat={chat} chats={chats} onDeleted={() => chat.id === open && show(null)} />}
                </li>
              ))}
            </ul>
          )}
          {chats.list.hasNextPage && (
            <Button variant="ghost" size="sm" className="mt-2 w-full" loading={chats.list.isFetchingNextPage} onClick={() => void chats.list.fetchNextPage()}>
              {t("chat.list.more")}
            </Button>
          )}
        </div>
      </aside>

      <div className={cn("min-w-0 flex-1 flex-col", listOnPhone ? "hidden lg:flex" : "flex")}>
        <div className="border-b border-border px-2 py-2 lg:hidden">
          <Button variant="ghost" size="sm" onClick={() => setListOnPhone(true)}>
            <ChevronLeft aria-hidden className="rtl:rotate-180" />
            {t("chat.list.title")}
          </Button>
        </div>
        {chats.access ? (
          <ChatPage
            // A chat chosen from the list starts afresh; the one just started keeps its page.
            key={open === null || open === started ? `new-${fresh}` : open}
            workspaceId={workspaceId}
            conversationId={open}
            account={account}
            access={{ replies: chats.access.replies, lead: chats.access.lead, briefReady: chats.access.briefReady, pictures: chats.access.pictures, maxPictures: chats.access.maxPictures }}
            onStarted={(id) => {
              setStarted(id);
              setListOnPhone(false);
              onOpen(id, true);
            }}
            replyActions={replyActions}
          />
        ) : chats.list.isError ? null : (
          <Loader className="m-auto" />
        )}
      </div>
    </div>
  );
}
