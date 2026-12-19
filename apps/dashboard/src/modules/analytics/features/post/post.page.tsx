import { PageLoader } from "@orvistra/ui/app/loader";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { codeOf, LoadFailed, Num, Panel, PostPicture } from "../../shared/parts";
import { SeriesChart } from "../../shared/series-chart";
import { useAnalyticsFormat } from "../../shared/use-analytics-format";
import { PostComments } from "./comments";
import { usePost } from "./use-post";

const NUMBERS = ["reach", "impressions", "views", "engagements", "engagementRate", "likes", "comments", "shares", "saves", "clicks"] as const;

/**
 * One post (social-analytics.md, The pages): its picture from our storage, its words, its link on
 * the channel, its numbers against its channel's usual, how they grew, and its comments. A post
 * that is gone (its channel was disconnected) says so, with the way back. UI only; see usePost.
 */
export function PostPage({ workspaceId, channelPostId }: { workspaceId: string; channelPostId: string }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const { post, comments, commentItems, commentsState } = usePost(workspaceId, channelPostId);
  const back = (
    <Button asChild variant="ghost" size="sm" className="-ms-2">
      <Link to="/w/$workspaceId/analytics" params={{ workspaceId }} search={{ tab: "posts" }}>
        <ArrowLeft aria-hidden className="rtl:rotate-180" />
        {t("analytics.post.back")}
      </Link>
    </Button>
  );
  if (post.isPending) return <PageLoader />;
  if (post.isError) {
    const code = codeOf(post.error);
    return (
      <div className="space-y-5">
        {back}
        {code === "not_found" || code === "social_closed" ? (
          <Alert>
            <AlertDescription>{t(code === "not_found" ? "analytics.post.notFound" : "error.social_closed")}</AlertDescription>
          </Alert>
        ) : (
          <LoadFailed error={post.error} onRetry={() => void post.refetch()} retrying={post.isFetching} />
        )}
      </div>
    );
  }

  const { post: found, days, usual } = post.data;
  const channel = t(`brief.channel.${found.channel}`);
  /** How this post's number stands against the mean of its channel's other posts. */
  const against = (change: number | null): ReactNode => {
    if (usual.posts === 0) return t("analytics.post.usual.none");
    if (change === null) return undefined;
    return t(change > 0 ? "analytics.post.usual.above" : change < 0 ? "analytics.post.usual.below" : "analytics.post.usual.same", { change: format.share(Math.abs(change)) });
  };
  const hints: Partial<Record<(typeof NUMBERS)[number], ReactNode>> = {
    reach: against(usual.reachChange),
    engagements: against(usual.engagementsChange),
    engagementRate: against(usual.engagementRateChange),
  };
  const growth = days.map((day) => ({ ...day, x: day.day }));

  return (
    <div className="space-y-5">
      {back}
      <header className="flex flex-col gap-5 md:flex-row md:items-start">
        <PostPicture workspaceId={workspaceId} fileId={found.fileId} large className="md:w-64" />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{t("analytics.post.title", { channel })}</h1>
            <Badge variant="off">{t(`analytics.kind.${found.kind}`)}</Badge>
            <Badge variant={found.postId ? "info" : "off"}>{t(found.postId ? "analytics.post.ours" : "analytics.post.elsewhere")}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {t("analytics.post.published", { when: format.moment(found.publishedAt) })}
            {found.campaignTitle && (
              <>
                {" · "}
                <bdi>{found.campaignTitle}</bdi>
              </>
            )}
          </p>
          <p className="max-w-2xl whitespace-pre-wrap break-words">{found.text ? <bdi>{found.text}</bdi> : <span className="text-muted-foreground">{t("analytics.posts.noText")}</span>}</p>
          {found.kind === "video" && <p className="text-[13px] text-muted-foreground">{t("analytics.post.video")}</p>}
          {found.url && (
            <Button asChild variant="outline" size="sm">
              <a href={found.url} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden />
                {t("analytics.post.open", { channel })}
              </a>
            </Button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {NUMBERS.map((metric) => (
          <StatCard key={metric} label={t(`analytics.metric.${metric}`)} value={<Num value={found[metric]} format={metric === "engagementRate" ? format.share : format.short} />} hint={found[metric] === null ? t("analytics.notGiven.long") : hints[metric]} />
        ))}
        {found.kind === "video" && (
          <>
            <StatCard label={t("analytics.post.watch")} value={<Num value={found.averageWatchSeconds} format={(seconds) => t("analytics.post.seconds", { count: format.whole(seconds) })} />} hint={found.averageWatchSeconds === null ? t("analytics.notGiven.long") : undefined} />
            <StatCard label={t("analytics.post.completion")} value={<Num value={found.completionRate} format={format.share} />} hint={found.completionRate === null ? t("analytics.notGiven.long") : undefined} />
          </>
        )}
      </div>
      {found.readAt && <p className="text-[13px] text-muted-foreground">{t("analytics.post.readAt", { when: format.moment(found.readAt) })}</p>}

      {/* A line needs two days: until then its place says so, without an empty chart. */}
      {days.length < 2 ? (
        <Panel title={t("analytics.post.growth")}>
          <p className="py-6 text-center text-sm text-muted-foreground">{t("analytics.post.growth.wait")}</p>
        </Panel>
      ) : (
        <SeriesChart
          title={t("analytics.post.growth")}
          note={t("analytics.post.growth.note")}
          kind="line"
          points={growth}
          series={[
            { key: "reach", label: t("analytics.metric.reach") },
            { key: "views", label: t("analytics.metric.views") },
            { key: "engagements", label: t("analytics.metric.engagements") },
          ]}
          xLabel={t("analytics.chart.day")}
          formatX={format.day}
          formatY={format.short}
          formatValue={format.whole}
        />
      )}

      <PostComments comments={comments} items={commentItems} state={commentsState} />
    </div>
  );
}
