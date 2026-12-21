import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Send } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Post, PublishReason } from "../../shared/posts.service";

/** Reasons the person settles on the channels page. */
const ON_CHANNELS: readonly PublishReason[] = ["no_account", "reconnect_needed", "choices_needed"];

/** A post's border on its day, always the same width so a change of state moves nothing: red not sent, yellow something stands in its way, green published, none while it simply waits. */
const BORDER = { bad: "border-error", warn: "border-brand-yellow", ok: "border-tone-ok-foreground", none: "border-transparent" } as const;

/**
 * How a post's way out stands, for its chip on the calendar: the border's colour, a word for it
 * (read out, since a colour alone says nothing to a screen reader) and the sentence of its tooltip.
 * Both are null for a post that simply waits for its time.
 */
export function usePostMark(): (post: Post) => { border: string; word: string | null; tip: string | null } {
  const { t, locale } = useT();
  return (post) => {
    const { state, reason, publishedAt } = post.publish;
    const why = reason && reason !== "missed" ? ` ${t(`calendar.publish.reason.${reason}`)}` : "";
    if (state === "scheduled") return reason ? { border: BORDER.warn, word: t("calendar.publish.badge.blocked"), tip: `${t("calendar.publish.blocked")}${why}` } : { border: BORDER.none, word: null, tip: null };
    if (state === "publishing") return { border: BORDER.none, word: t("calendar.publish.badge.publishing"), tip: t("calendar.publish.publishing") };
    if (state === "published") {
      const when = publishedAt ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", numberingSystem: "latn" }).format(new Date(publishedAt)) : null;
      return { border: BORDER.ok, word: t("calendar.publish.badge.published"), tip: when ? t("calendar.publish.published.at", { when }) : t("calendar.publish.published") };
    }
    return { border: BORDER.bad, word: t(`calendar.publish.badge.${state}`), tip: `${t(state === "missed" ? "calendar.publish.missed" : "calendar.publish.failed")}${why}` };
  };
}

/**
 * A post's way out, in its window (social-publishing.md, States): published with its link; going
 * out; not sent, with why and a way to send it again; or what stands in its way before its time.
 * A scheduled post with nothing in its way says only whether the store's link goes out with it
 * (commerce/tracked-links.md). UI only.
 */
export function PostStatus({ workspaceId, post, sending, sendError, onSendAgain }: { workspaceId: string; post: Post; sending: boolean; sendError: string | null; onSendAgain: () => void }) {
  const { t, locale } = useT();
  const { state, reason, publishedAt, url } = post.publish;
  const channels = reason && ON_CHANNELS.includes(reason) && (
    <Button asChild variant="outline" size="sm">
      <Link to="/w/$workspaceId/channels" params={{ workspaceId }}>
        {t("calendar.publish.channels")}
      </Link>
    </Button>
  );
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
