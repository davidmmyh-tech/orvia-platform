import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow, TableSortHead } from "@orvistra/ui/ui/table";
import { Link } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { PostSort, Scope } from "../../shared/analytics.service";
import { LoadFailed, Num, PostPicture } from "../../shared/parts";
import { useAnalyticsFormat } from "../../shared/use-analytics-format";
import { usePosts } from "./use-analytics";

/** The numbers a post is listed and sorted by, in the table's order. */
const NUMBERS = ["reach", "impressions", "views", "engagements", "engagementRate", "likes", "comments", "shares", "saves", "clicks"] as const satisfies readonly PostSort[];
const ALL = "all";
const COLUMNS = NUMBERS.length + 4;

/**
 * The Posts tab (social-analytics.md, The pages): every post published in the period, ours and
 * those made elsewhere, sorted by any number and narrowed to a campaign; more are read with Show
 * more. UI only; see usePosts.
 */
export function PostsTab({ workspaceId, scope }: { workspaceId: string; scope: Scope }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const { posts, items, total, sort, sortBy, campaignId, setCampaignId, campaigns } = usePosts(workspaceId, scope);
  const direction = (by: PostSort) => (sort.by !== by ? "none" : sort.order === "asc" ? "ascending" : "descending");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full max-w-xs">
        <Field id="analytics-campaign" label={t("analytics.posts.campaign")}>
          <Select value={campaignId ?? ALL} onValueChange={(value) => setCampaignId(value === ALL ? undefined : value)}>
            <SelectTrigger className="w-full" {...fieldAria("analytics-campaign", {})}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("analytics.posts.campaign.all")}</SelectItem>
              {campaigns.map((campaign) => (
                <SelectItem key={campaign.campaignId} value={campaign.campaignId}>
                  {campaign.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        </div>
        {/* Kept in place while a page loads, so the table under it does not move. */}
        <p className="min-h-5 text-[13px] text-muted-foreground tabular-nums" aria-live="polite">
          {posts.data && total > 0 ? t("analytics.posts.count", { shown: items.length, total }) : ""}
        </p>
      </div>

      {posts.isError && <LoadFailed error={posts.error} onRetry={() => void posts.refetch()} retrying={posts.isFetching} />}

      <Table aria-busy={posts.isFetching} aria-label={t("analytics.tab.posts")}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("analytics.col.post")}</TableHead>
            <TableHead>{t("analytics.col.channel")}</TableHead>
            <TableHead>{t("analytics.col.campaign")}</TableHead>
            <TableSortHead direction={direction("published")} onSort={() => sortBy("published")}>
              {t("analytics.col.published")}
            </TableSortHead>
            {NUMBERS.map((metric) => (
              <TableSortHead key={metric} direction={direction(metric)} onSort={() => sortBy(metric)} className="text-end">
                {t(`analytics.metric.${metric}`)}
              </TableSortHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {posts.isPending ? (
            <TableLoadingRows rows={8} columns={COLUMNS} />
          ) : items.length === 0 && !posts.isError ? (
            <TableEmpty
              colSpan={COLUMNS}
              icon={<FileText aria-hidden />}
              title={t(campaignId ? "analytics.posts.noneInCampaign" : "analytics.posts.none")}
              description={t(campaignId ? "analytics.posts.noneInCampaign.next" : "analytics.posts.none.next")}
              action={
                campaignId && (
                  <Button variant="outline" size="sm" onClick={() => setCampaignId(undefined)}>
                    {t("analytics.posts.campaign.clear")}
                  </Button>
                )
              }
            />
          ) : (
            items.map((post) => (
              <TableRow key={post.id}>
                <TableCell className="min-w-64">
                  <Link to="/w/$workspaceId/analytics/posts/$channelPostId" params={{ workspaceId, channelPostId: post.id }} className="flex items-center gap-3 rounded-md outline-none hover:underline focus-visible:outline-2 focus-visible:outline-primary">
                    <PostPicture workspaceId={workspaceId} fileId={post.fileId} />
                    <span className="line-clamp-2 max-w-72 font-medium">
                      <bdi>{post.text ?? t("analytics.posts.noText")}</bdi>
                    </span>
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {t(`brief.channel.${post.channel}`)}
                  <span className="block text-[13px] text-muted-foreground">{t(`analytics.kind.${post.kind}`)}</span>
                </TableCell>
                <TableCell className="max-w-40 truncate">{post.campaignTitle ? <bdi>{post.campaignTitle}</bdi> : <span className="text-muted-foreground">{t("analytics.posts.elsewhere")}</span>}</TableCell>
                <TableCell className="whitespace-nowrap">{format.moment(post.publishedAt)}</TableCell>
                {NUMBERS.map((metric) => (
                  <TableCell key={metric} className="text-end">
                    <Num value={post[metric]} format={metric === "engagementRate" ? format.share : format.short} />
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {posts.hasNextPage && (
        <div className="flex justify-center">
          <Button variant="outline" loading={posts.isFetchingNextPage} onClick={() => void posts.fetchNextPage()}>
            {t("analytics.showMore")}
          </Button>
        </div>
      )}
    </div>
  );
}
