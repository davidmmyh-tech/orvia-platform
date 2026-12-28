import { Badge } from "@orvistra/ui/ui/badge";
import { useT } from "@/lib/i18n";
import type { TaskWork } from "./task.service";

type DraftPost = NonNullable<TaskWork["draft"]>["posts"][number];

/**
 * A Social manager's draft as its posts (plan-and-tasks.md, Reviewing a draft): one short row per
 * post, as the API read it, so a person reads what will go out and not the draft's markup. When it
 * goes out is said as it was asked for: a date, as soon as it is approved, or a day of the campaign. UI only.
 */
export function DraftPosts({ posts }: { posts: readonly DraftPost[] }) {
  const { t, locale } = useT();
  // A date alone, the same day for everyone who reads it: no clock moves it.
  const date = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC", numberingSystem: "latn" });
  const when = (post: DraftPost): string => {
    if (post.now) return t("team.work.post.now");
    const day = post.date !== null ? date.format(new Date(`${post.date}T00:00:00Z`)) : post.day !== null ? t("team.work.post.day", { day: String(post.day) }) : null;
    return [day, post.time].filter(Boolean).join(" · ");
  };
  return (
    <ol aria-label={t("team.work.posts", { count: String(posts.length) })} className="divide-y rounded-lg border">
      {posts.map((post, index) => (
        <li key={index} className="space-y-1.5 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
            <span className="tabular-nums">{index + 1}.</span>
            <Badge variant="off">{post.channel ? t(`brief.channel.${post.channel}`) : t("team.work.post.noChannel")}</Badge>
            {when(post) && <span className="tabular-nums">{when(post)}</span>}
          </div>
          <p dir="auto" className="text-sm whitespace-pre-line">
            {post.caption}
          </p>
          {post.callToAction && (
            <p dir="auto" className="text-sm font-medium">
              {post.callToAction}
            </p>
          )}
          {post.hashtags.length > 0 && (
            <p dir="auto" className="text-[13px] text-muted-foreground">
              {post.hashtags.map((tag) => `#${tag}`).join(" ")}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
