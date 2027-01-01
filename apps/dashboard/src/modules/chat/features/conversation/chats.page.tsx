import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { cn } from "@orvistra/ui/lib/utils";
import { PanelLeftClose, PanelLeftOpen, Search, SquarePen } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import type { Me } from "@/lib/session";
import type { ChatMessage } from "../../shared/chat.service";
import { ChatPage } from "./chat.page";
import { ChatActions } from "./chat-actions";
import { ChatHelp } from "./chat-help";
import { groupChats } from "./chat-groups";
import { useChats } from "./use-chats";
import { useLiveChats } from "./use-live-chats";

type Account = Me["accounts"][number];

/** Whether the list is folded away on a wide screen: the person's choice on this device. */
const FOLDED_KEY = "orvistra.chat.list-folded";
const readFolded = () => {
  try {
    return localStorage.getItem(FOLDED_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * The chat (ai-and-chat.md, Chats): the workspace's chats, by day, beside the open one. `open` is
 * the chat in the address; null shows a new one, started by its first message. The list folds
 * away to leave the conversation the whole width; on a phone one of the two shows at a time.
 * UI only; see useChats.
 */
export function ChatsPage({
  workspaceId,
  account,
  open,
  onOpen,
  replyActions,
  aboveComposer,
  tools,
  work,
  onWorkShown,
  starter,
}: {
  workspaceId: string;
  /** Shown at the top corner of the chat, before the question button: a way to somewhere the chat leans on (the workspace's skills). */
  tools?: ReactNode;
  account: Account;
  open: string | null;
  /** Show this chat (null: a new one). `started`: it is the new one just started here, so nothing reloads. */
  onOpen: (id: string | null, started?: boolean) => void;
  replyActions?: (message: ChatMessage, conversationId: string) => ReactNode;
  /** A line above the composer, handed on to the open chat. */
  aboveComposer?: ReactNode;
  /** The piece of work whose card a link leads to, in the open chat; `onWorkShown` once it was. */
  work?: string | null;
  onWorkShown?: () => void;
  /** What a new chat's composer opens with (a new campaign's goal, from the campaigns page). */
  starter?: string;
}) {
  const { t } = useT();
  const chats = useChats(workspaceId);
  useLiveChats(workspaceId);
  // A chat started here keeps its page while its first answer streams: only choosing another starts a new one.
  const [started, setStarted] = useState<string | null>(null);
  const [listOnPhone, setListOnPhone] = useState(false);
  const [folded, setFolded] = useState(readFolded);
  // Each new chat is a page of its own; it keeps that page once the first message gives it an id.
  const [fresh, setFresh] = useState(0);
  const show = (id: string | null) => {
    setStarted(null);
    if (id === null) setFresh((n) => n + 1);
    setListOnPhone(false);
    onOpen(id);
  };
  const fold = (next: boolean) => {
    setFolded(next);
    try {
      localStorage.setItem(FOLDED_KEY, next ? "1" : "0");
    } catch {
      // The choice is kept for this visit only.
    }
  };
  const tool = (label: string, icon: ReactNode, onClick: () => void, className?: string) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick} className={className}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
  const groups = groupChats(chats.items, new Date());

  return (
    <div className="flex min-h-0 flex-1">
      <aside aria-label={t("chat.list.title")} className={cn("w-full shrink-0 flex-col border-e border-border bg-background lg:w-72", listOnPhone ? "flex" : "hidden", !folded && "lg:flex")}>
        <div className="flex items-center justify-between gap-2 px-3 pt-3">
          <h2 className="px-1 text-sm font-semibold">{t("chat.list.title")}</h2>
          <div className="flex items-center gap-1">
            {tool(t("chat.list.new"), <SquarePen aria-hidden />, () => show(null))}
            {tool(t("chat.list.fold"), <PanelLeftClose aria-hidden className="rtl:rotate-180" />, () => (listOnPhone ? setListOnPhone(false) : fold(true)))}
          </div>
        </div>
        <div className="relative px-3 py-2">
          <Search aria-hidden className="pointer-events-none absolute start-6 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={chats.search}
            onChange={(event) => chats.setSearch(event.target.value)}
            placeholder={t("chat.list.search")}
            aria-label={t("chat.list.search")}
            className="h-9 w-full rounded-lg border border-border bg-card ps-9 pe-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-focus"
          />
        </div>
        <div className={cn("relative min-h-0 flex-1 overflow-y-auto px-2 pb-3", chats.list.isPlaceholderData && "opacity-60")} aria-busy={chats.list.isPlaceholderData}>
          {/* Nothing was read at all: beside the list, the page says it. On a phone the list is a screen of its own. */}
          {chats.list.isError && (
            <Alert variant="destructive" className={cn("m-2", chats.unread && "lg:hidden")}>
              <AlertDescription className="space-y-2">
                <p>
                  {t("chat.list.failed")} {t(errorKeyOf(chats.list.error))}
                </p>
                <Button variant="outline" size="sm" loading={chats.list.isFetching} onClick={() => void chats.list.refetch()}>
                  {t("chat.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {chats.list.isPending ? (
            <Loader className="mt-8" label={t("chat.list.loading")} />
          ) : chats.list.isLoadingError ? null : chats.items.length === 0 ? (
            <div className="space-y-2 p-4 text-center text-sm text-muted-foreground">
              <p>{t(chats.searching ? "chat.list.noMatch" : "chat.list.empty")}</p>
              {chats.searching && (
                <Button variant="outline" size="sm" onClick={() => chats.setSearch("")}>
                  {t("chat.list.clear")}
                </Button>
              )}
            </div>
          ) : (
            groups.map(({ group, items }) => (
              <section key={group} aria-labelledby={`chat-group-${group}`} className="mt-3 first:mt-1">
                <h3 id={`chat-group-${group}`} className="px-3 pb-1 text-xs font-medium text-muted-foreground">
                  {t(`chat.list.group.${group}`)}
                </h3>
                <ul>
                  {items.map((chat) => (
                    <li key={chat.id} className={cn("group flex items-center rounded-lg pe-1 hover:bg-subtle", chat.id === open && "bg-subtle")}>
                      <button
                        type="button"
                        aria-current={chat.id === open ? "page" : undefined}
                        onClick={() => show(chat.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-2 text-start focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <span className={cn("truncate text-sm", chat.id === open && "font-medium")}>{chat.title}</span>
                        {chat.campaignId && <Badge variant="off">{t("chat.list.campaign")}</Badge>}
                      </button>
                      {chat.canEdit && (
                        <span className={cn("lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100 lg:has-[[data-state=open]]:opacity-100", chat.id === open && "lg:opacity-100")}>
                          <ChatActions chat={chat} chats={chats} onDeleted={() => chat.id === open && show(null)} />
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
          {chats.list.hasNextPage && (
            <Button variant="ghost" size="sm" className="mt-2 w-full" loading={chats.list.isFetchingNextPage} onClick={() => void chats.list.fetchNextPage()}>
              {t("chat.list.more")}
            </Button>
          )}
        </div>
      </aside>

      <div className={cn("relative min-w-0 flex-1 flex-col bg-card", listOnPhone ? "hidden lg:flex" : "flex")}>
        <div className="absolute end-3 top-2 z-10 flex items-center gap-2">
          {tools}
          <ChatHelp />
        </div>
        {/* With the list away: the way back to it, and a new chat. Always on a phone, where the list is its own screen. */}
        <div className={cn("flex items-center gap-1 px-2 pt-2", !folded && "lg:hidden")}>
          {tool(t("chat.list.title"), <PanelLeftOpen aria-hidden className="rtl:rotate-180" />, () => fold(false), "hidden lg:inline-flex")}
          {tool(t("chat.list.title"), <PanelLeftOpen aria-hidden className="rtl:rotate-180" />, () => setListOnPhone(true), "lg:hidden")}
          {tool(t("chat.list.new"), <SquarePen aria-hidden />, () => show(null))}
        </div>
        {chats.access ? (
          <ChatPage
            // A chat chosen from the list starts afresh; the one just started keeps its page.
            key={open === null || open === started ? `new-${fresh}` : open}
            workspaceId={workspaceId}
            conversationId={open}
            account={account}
            access={{ replies: chats.access.replies, role: chats.access.role, briefReady: chats.access.briefReady, pictures: chats.access.pictures, maxPictures: chats.access.maxPictures, voice: chats.access.voice }}
            onStarted={(id) => {
              setStarted(id);
              setListOnPhone(false);
              onOpen(id, true);
            }}
            replyActions={replyActions}
            aboveComposer={aboveComposer}
            work={work}
            onWorkShown={onWorkShown}
            starter={open === null ? starter : undefined}
          />
        ) : chats.unread ? (
          <Alert variant="destructive" className="m-auto w-fit max-w-md">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <p>
                {t("chat.list.failed")} {t(errorKeyOf(chats.unread.error))}
              </p>
              <Button variant="outline" size="sm" loading={chats.unread.retrying} onClick={chats.unread.retry}>
                {t("chat.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <Loader className="m-auto" />
        )}
      </div>
    </div>
  );
}
