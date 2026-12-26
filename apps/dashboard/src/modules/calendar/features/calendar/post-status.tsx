import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Send } from "lucide-react";
import { useT } from "@/lib/i18n";
import { PlanWay } from "@/lib/plan-banner";
import type { Me } from "@/lib/session";
import type { Post } from "../../shared/posts.service";
import { ON_CHANNELS } from "./blocked-posts";

/**
 * A post's way out, in its window (social-publishing.md, States): published with its link; going
 * out; not sent, with why and a way to send it again; or what stands in its way before its time.
 * A scheduled post with nothing in its way says only whether the store's link goes out with it
 * (commerce/tracked-links.md). What stands in its way comes with the way to settle it: the channels
 * page, or for a post that waits for a plan (`plan_required`) the plans for the owner, and for
 * anyone else asking the owner or who chooses it. UI only.
 */
export function PostStatus({ workspaceId, post, account, sending, sendError, onSendAgain }: { workspaceId: string; post: Post; /** The workspace's account: who is looking decides the way to a plan. */ account?: Me["accounts"][number]; sending: boolean; sendError: string | null; onSendAgain: () => void }) {
  const { t, locale } = useT();
  const { state, reason, publishedAt, url } = post.publish;
  const channels =
    reason && ON_CHANNELS.includes(reason) ? (
      <Button asChild variant="outline" size="sm">
        <Link to="/w/$workspaceId/channels" params={{ workspaceId }}>
          {t("calendar.publish.channels")}
        </Link>
      </Button>
    ) : reason === "plan_required" && account && !account.deletionScheduledFor ? (
      <PlanWay account={account} />
    ) : null;
  if (state === "published") {
    const when = publishedAt ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", numberingSystem: "latn" }).format(new Date(publishedAt)) : null;
    return (
      <Alert variant="success">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>{when ? t("calendar.publish.published.at", { when }) : t("calendar.publish.published")}</span>
          {url && (
            <Button asChild variant="outline" size="sm">
              <a href={url} target="_blank" rel="noreferrer noopener">
                <ExternalLink aria-hidden />
                {t("calendar.publish.view")}
              </a>
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }
  if (state === "publishing") {
    return (
      <Alert>
        <AlertDescription>{t("calendar.publish.publishing")}</AlertDescription>
      </Alert>
    );
  }
  if (state === "scheduled") {
    if (!reason) return post.publish.storeLink ? <p className="text-[13px] text-muted-foreground">{t("calendar.publish.storeLink")}</p> : null;
    return (
      <Alert variant="warning">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>
            {t("calendar.publish.blocked")} {t(`calendar.publish.reason.${reason}`)}
          </span>
          {channels}
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert variant="destructive">
      <AlertDescription className="space-y-2">
        <p>
          {t(state === "missed" ? "calendar.publish.missed" : "calendar.publish.failed")} {reason && reason !== "missed" && t(`calendar.publish.reason.${reason}`)}
        </p>
        {sendError && <p className="font-semibold">{t(`error.${sendError}` as never)}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" loading={sending} onClick={onSendAgain}>
            <Send aria-hidden className="rtl:-scale-x-100" />
            {t("calendar.publish.again")}
          </Button>
          {channels}
        </div>
      </AlertDescription>
    </Alert>
  );
}
