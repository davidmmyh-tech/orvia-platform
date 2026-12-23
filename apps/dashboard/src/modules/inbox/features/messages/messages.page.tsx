import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { MessageKind, MessagesShown } from "../../shared/inbox.service";
import { MessageCard } from "./message-card";
import { useMessages } from "./use-messages";

const KINDS: readonly MessageKind[] = ["question", "feedback", "complaint"];
const ALL = "all";

/** A store's messages from shoppers (sites/messages.md), for anyone in the workspace. UI only; see useMessages. */
export function MessagesPage({ workspaceId, workspaceName, tabs, websiteLink }: { workspaceId: string; workspaceName: string; tabs?: ReactNode; websiteLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  const list = useMessages(workspaceId);
  const { messages, items } = list;
  const notSetUp = messages.error instanceof ApiError && messages.error.errorCode === "store_not_set_up";

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("inbox.title")}</h1>
        {/* Whose store these are: a person with several workspaces may come here from the top bar. */}
        <p className="font-medium">{t("inbox.in", { workspace: workspaceName })}</p>
        {tabs}
        <p className="max-w-prose text-muted-foreground">{t("inbox.intro")}</p>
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
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Tabs value={list.shown} onValueChange={(value) => list.show(value as MessagesShown)} aria-label={t("inbox.show.label")}>
              <TabsList>
                <TabsTrigger value="open">{t("inbox.show.open")}</TabsTrigger>
                <TabsTrigger value="done">{t("inbox.show.done")}</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="space-y-1.5">
              <Label htmlFor="messages-kind">{t("inbox.kind.label")}</Label>
              <Select value={list.kind ?? ALL} onValueChange={(value) => list.setKind(value === ALL ? undefined : (value as MessageKind))}>
                <SelectTrigger id="messages-kind" className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t("inbox.kind.all")}</SelectItem>
                  {KINDS.map((kind) => (
                    <SelectItem key={kind} value={kind}>
                      {t(`inbox.kind.${kind}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {messages.isPending ? (
            <div className="flex min-h-60 items-center justify-center">
              <Loader />
            </div>
          ) : messages.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center gap-3">
                <span>
                  {t("inbox.loadFailed")} {t(errorKeyOf(messages.error))}
                </span>
                <Button variant="outline" size="sm" onClick={() => void messages.refetch()}>
                  {t("common.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : items.length === 0 ? (
            <div className="flex min-h-60 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-8 text-center">
              <p className="max-w-prose text-muted-foreground">{t(list.kind ? "inbox.empty.kind" : list.shown === "done" ? "inbox.empty.done" : "inbox.empty.open")}</p>
              {list.kind && (
                <Button variant="outline" size="sm" onClick={() => list.setKind(undefined)}>
                  {t("inbox.empty.clear")}
                </Button>
              )}
            </div>
          ) : (
            <ul className="space-y-3" aria-busy={messages.isFetching}>
              {items.map((message) => (
                <MessageCard key={message.id} message={message} onStatus={(status) => list.setStatus(message.id, status)} failure={list.failed?.messageId === message.id ? list.failed.error : null} />
              ))}
            </ul>
          )}

          {messages.hasNextPage && (
            <div className="flex justify-center">
              <Button variant="outline" size="sm" loading={messages.isFetchingNextPage} onClick={() => void messages.fetchNextPage()}>
                {t("inbox.more")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
