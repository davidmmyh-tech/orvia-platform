import { Badge } from "@orvistra/ui/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { HomeEmpty, HomeFailed, HomeLink, HomeLoading, HomeSection } from "@/lib/home/home-parts";
import { useT } from "@/lib/i18n";
import { usePostMark } from "../../shared/post-mark";
import { postsQuery } from "../../shared/posts-queries";

/** How far ahead the home looks, and how many posts it lists. */
const AHEAD_DAYS = 7;
export const COMING_UP_SHOWN = 4;

/** From now to `AHEAD_DAYS` on, fixed when the home opens so its read keeps one key. Pure. */
export function aheadOf(now: Date): { from: string; to: string } {
  return { from: now.toISOString(), to: new Date(now.getTime() + AHEAD_DAYS * 86_400_000).toISOString() };
}

/**
 * On a workspace's home (workspace-home.md): the next posts planned, earliest first, each with what
 * stands in its way if anything does, a word for one that goes out as a video, and the way to the
 * calendar. UI only.
 */
export function ComingUp({ workspaceId, className }: { workspaceId: string; className?: string }) {
  const { t, locale } = useT();
  const [range] = useState(() => aheadOf(new Date()));
  const posts = useQuery(postsQuery(workspaceId, range.from, range.to));
  const markOf = usePostMark();
  const when = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const next = (posts.data?.posts ?? []).filter((post) => post.publish.state === "scheduled" || post.publish.state === "publishing").slice(0, COMING_UP_SHOWN);

  return (
    <HomeSection
      framed
      className={className}
      title={t("home.comingUp.title")}
      action={
        <HomeLink to="/w/$workspaceId/calendar" params={{ workspaceId }}>
          {t("home.comingUp.open")}
        </HomeLink>
      }
    >
      {posts.isPending ? (
        <HomeLoading label={t("home.comingUp.loading")} />
      ) : posts.isError ? (
        <HomeFailed what={t("home.comingUp.failed")} error={posts.error} retry={() => void posts.refetch()} />
      ) : next.length === 0 ? (
        <HomeEmpty text={t("home.comingUp.empty")} />
      ) : (
        <ul className="-mx-2 divide-y divide-border">
          {next.map((post) => {
            const mark = markOf(post);
            return (
              <li key={post.id}>
                <Link to="/w/$workspaceId/calendar" params={{ workspaceId }} className="flex min-h-14 items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-primary">
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block truncate text-sm font-medium" dir="auto">
                      {post.caption}
                    </span>
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {[when.format(new Date(post.scheduledAt)), post.channel ? t(`brief.channel.${post.channel}`) : t("home.comingUp.anyChannel"), ...(post.video ? [t("calendar.post.mark.video")] : []), post.campaignTitle].join(" · ")}
                    </span>
                  </span>
                  {mark.word && <Badge variant={post.publish.state === "publishing" ? "info" : "warn"}>{mark.word}</Badge>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </HomeSection>
  );
}
