import { Badge } from "@orvistra/ui/ui/badge";
import { useT } from "@/lib/i18n";
import type { TaskWork } from "./task.service";

type DraftPost = NonNullable<TaskWork["draft"]>["posts"][number];

/**
 * A Social manager's draft as its posts (plan-and-tasks.md, Reviewing a draft): one short row per
 * post, as the API read it, so a person reads what will go out and not the draft's markup. UI only.
 */
export function DraftPosts({ posts }: { posts: readonly DraftPost[] }) {
  const { t } = useT();
  return (
    <ol aria-label={t("team.work.posts", { count: String(posts.length) })} className="divide-y rounded-lg border">
      {posts.map((post, index) => (
        <li key={index} className="space-y-1.5 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
            <span className="tabular-nums">{index + 1}.</span>
            <Badge variant="off">{post.channel ? t(`brief.channel.${post.channel}`) : t("team.work.post.noChannel")}</Badge>
            {(post.day !== null || post.time !== null) && (
              <span className="tabular-nums">{[post.day !== null && t("team.work.post.day", { day: String(post.day) }), post.time].filter(Boolean).join(" · ")}</span>
            )}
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
