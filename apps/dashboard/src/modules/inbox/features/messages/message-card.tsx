import { errorKeyOf } from "@orvistra/api-client/form";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { useT } from "@/lib/i18n";
import type { StoreMessage } from "../../shared/inbox.service";
import { formatWhen } from "../../shared/message-rules";
import { ReachLinks } from "../../shared/reach-links";

/**
 * One shopper's message: its type, who wrote and when, what they wrote, the ways to answer them
 * (outside Orvistra), and moving it on. A refused change shows under it. UI only.
 */
export function MessageCard({ message, onStatus, failure }: { message: StoreMessage; onStatus: (status: StoreMessage["status"]) => void; failure: unknown }) {
  const { t, locale } = useT();
  const isNew = message.status === "new";
  return (
    <li className="space-y-3 rounded-2xl border bg-card p-5" aria-labelledby={`message-${message.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`message-${message.id}`} className="font-semibold">
          {t(`inbox.kind.${message.kind}`)}
        </h2>
        {isNew && <Badge variant="info">{t("inbox.status.new")}</Badge>}
        {message.source === "chat_away" && <Badge variant="off">{t("inbox.source.chat_away")}</Badge>}
        <span className="ms-auto text-[13px] text-muted-foreground">{formatWhen(message.createdAt, locale)}</span>
      </div>
      <p className="whitespace-pre-line break-words" dir="auto">
        {message.body}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        <span className="font-medium text-foreground">{message.name ?? t("inbox.anonymous")}</span>
        {message.email && <span dir="ltr">{message.email}</span>}
        {message.phone && <span dir="ltr">{message.phone}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ReachLinks email={message.email} phone={message.phone} />
        <div className="ms-auto flex gap-2">
          {isNew && (
            <Button variant="ghost" size="sm" onClick={() => onStatus("read")}>
              {t("inbox.action.read")}
            </Button>
          )}
          {message.status === "done" ? (
            <Button variant="secondary" size="sm" onClick={() => onStatus("read")}>
              {t("inbox.action.reopen")}
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => onStatus("done")}>
              {t("inbox.action.done")}
            </Button>
          )}
        </div>
      </div>
      {failure !== null && (
        <p role="alert" className="text-[13px] font-semibold text-error">
          {t("inbox.action.failed", { reason: t(errorKeyOf(failure)) })}
        </p>
      )}
    </li>
  );
}
