import { errorKeyOf } from "@orvistra/api-client/form";
import { Button } from "@orvistra/ui/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@orvistra/ui/ui/dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Inbox } from "lucide-react";
import { useT } from "@/lib/i18n";
import { myInboxQuery } from "../../shared/inbox-queries";
import { formatCount } from "../../shared/message-rules";
import { useLiveInbox } from "./use-live-inbox";

/**
 * The top bar's messages (sites/messages.md): how many shoppers' messages are new across every
 * workspace the person can open, not only this one, and a way to each, named, the open one marked. Kept current by the live
 * connection. While it loads or fails the icon shows no number; the menu says why. UI only.
 */
export function InboxMenu({ currentId }: { currentId: string | null }) {
  const { t, locale } = useT();
  useLiveInbox();
  const inbox = useQuery(myInboxQuery);
  const total = inbox.data?.unread ?? 0;
  const label = total > 0 ? t("inbox.top.count", { count: formatCount(total, locale) }) : t("inbox.title");
  const waiting = inbox.data?.workspaces.filter((w) => w.unread > 0) ?? [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="relative" aria-label={label}>
          <Inbox aria-hidden />
          {total > 0 && (
            <span aria-hidden className="absolute -end-0.5 -top-0.5 min-w-5 rounded-full bg-primary px-1 text-[11px] leading-5 font-semibold tabular-nums text-primary-foreground">
              {formatCount(total, locale)}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>{t("inbox.top.title")}</DropdownMenuLabel>
        {inbox.isPending ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">{t("inbox.top.loading")}</p>
        ) : inbox.isError ? (
          <div className="space-y-2 px-2 py-3 text-sm">
            <p role="alert">
              {t("inbox.loadFailed")} {t(errorKeyOf(inbox.error))}
            </p>
            <Button variant="outline" size="sm" onClick={() => void inbox.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : waiting.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">{t("inbox.top.empty")}</p>
        ) : (
          waiting.map((workspace) => (
            <DropdownMenuItem key={workspace.workspaceId} asChild>
              {/* Straight to the chats when only chats wait. */}
              <Link to={workspace.chats === workspace.unread ? "/w/$workspaceId/messages/chats" : "/w/$workspaceId/messages"} params={{ workspaceId: workspace.workspaceId }} className="flex items-center gap-3">
                <span className="min-w-0">
                  <span className="block truncate">{workspace.name}</span>
                  {workspace.workspaceId === currentId && <span className="block text-[13px] text-muted-foreground">{t("inbox.top.current")}</span>}
                </span>
                <span className="ms-auto rounded-full bg-primary px-2 py-0.5 text-xs font-medium tabular-nums text-primary-foreground">{formatCount(workspace.unread, locale)}</span>
              </Link>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
