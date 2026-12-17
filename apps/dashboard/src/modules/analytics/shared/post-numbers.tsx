import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { ownPostQuery } from "./analytics-queries";
import { codeOf, Num } from "./parts";
import { useAnalyticsFormat } from "./use-analytics-format";

const SHOWN = ["reach", "engagements", "engagementRate"] as const;

/**
 * How a post we published is doing, for the calendar's post window (social-analytics.md, The
 * pages): its main numbers and a link to its page. Until its channel has been read it says so;
 * the room it takes is the same in every state, so the window does not move. UI only.
 */
export function PostNumbers({ workspaceId, postId }: { workspaceId: string; postId: string }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const post = useQuery(ownPostQuery(workspaceId, postId));
  // Analytics being off is not this window's news: the calendar works without it.
  if (post.isError && codeOf(post.error) === "social_closed") return null;
  return (
    <section aria-label={t("analytics.numbers.title")} aria-busy={post.isPending} className="relative space-y-2 rounded-xl border bg-subtle p-3">
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t("analytics.numbers.title")}</h3>
        {post.data && (
          <Link to="/w/$workspaceId/analytics/posts/$channelPostId" params={{ workspaceId, channelPostId: post.data.id }} className="rounded-sm text-[13px] font-semibold text-brand-text outline-none hover:underline focus-visible:outline-2 focus-visible:outline-primary">
            {t("analytics.numbers.open")}
          </Link>
        )}
      </div>
      {post.isError ? (
        <p className="flex min-h-11 items-center text-[13px] text-muted-foreground">{t(codeOf(post.error) === "not_found" ? "analytics.numbers.waiting" : "analytics.numbers.failed")}</p>
      ) : (
        <dl className="grid min-h-11 grid-cols-3 gap-2">
          {SHOWN.map((metric) => (
            <div key={metric}>
              <dt className="text-[13px] text-muted-foreground">{t(`analytics.metric.${metric}`)}</dt>
              <dd className="font-semibold">{post.data ? <Num value={post.data[metric]} format={metric === "engagementRate" ? format.share : format.short} /> : <span className="block h-3 w-10 rounded-md bg-skeleton" />}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
