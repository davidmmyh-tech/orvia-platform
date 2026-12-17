import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import type { AnalyticsPost } from "./analytics.service";
import { Num, PostPicture } from "./parts";
import { useAnalyticsFormat } from "./use-analytics-format";

/** A post in a short list: its picture, its first words, where and when it went out, and its rate. It opens the post's page. */
export function PostLine({ workspaceId, post }: { workspaceId: string; post: AnalyticsPost }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  return (
    <li>
      <Link to="/w/$workspaceId/analytics/posts/$channelPostId" params={{ workspaceId, channelPostId: post.id }} className="flex items-center gap-3 rounded-lg p-2 outline-none hover:bg-subtle focus-visible:outline-2 focus-visible:outline-primary">
        <PostPicture workspaceId={workspaceId} fileId={post.fileId} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            <bdi>{post.text ?? t("analytics.posts.noText")}</bdi>
          </span>
          <span className="block text-[13px] text-muted-foreground">
            {t(`brief.channel.${post.channel}`)} · {format.moment(post.publishedAt)}
          </span>
        </span>
        <span className="text-end">
          <span className="block text-sm font-semibold">
            <Num value={post.engagementRate} format={format.share} />
          </span>
          <span className="block text-[13px] text-muted-foreground">{t("analytics.metric.engagementRate")}</span>
        </span>
      </Link>
    </li>
  );
}
