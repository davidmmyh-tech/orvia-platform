import { PageLoader } from "@orvistra/ui/app/loader";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useT } from "@/lib/i18n";
import { campaignQuery } from "../../shared/analytics-queries";
import { codeOf, LoadFailed, Num, Panel } from "../../shared/parts";
import { PostLine } from "../../shared/post-line";
import { SeriesChart } from "../../shared/series-chart";
import { useAnalyticsFormat } from "../../shared/use-analytics-format";

const NUMBERS = ["reach", "impressions", "engagements", "engagementRate", "clicks"] as const;

/**
 * One campaign (social-analytics.md, The pages), over all its time: the sum of its published
 * posts' numbers, the same by channel and by day, and its posts ranked. One with no published post
 * says so. A campaign that is gone says so, with the way back. UI only.
 */
export function CampaignAnalyticsPage({ workspaceId, campaignId }: { workspaceId: string; campaignId: string }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const campaign = useQuery(campaignQuery(workspaceId, campaignId));
  const back = (
    <Button asChild variant="ghost" size="sm" className="-ms-2">
      <Link to="/w/$workspaceId/analytics" params={{ workspaceId }} search={{ tab: "campaigns" }}>
        <ArrowLeft aria-hidden className="rtl:rotate-180" />
        {t("analytics.campaign.back")}
      </Link>
    </Button>
  );
  if (campaign.isPending) return <PageLoader />;
  if (campaign.isError) {
    const code = codeOf(campaign.error);
    return (
      <div className="space-y-5">
        {back}
        {code === "not_found" || code === "social_closed" ? (
          <Alert>
            <AlertDescription>{t(code === "not_found" ? "analytics.campaign.notFound" : "error.social_closed")}</AlertDescription>
          </Alert>
        ) : (
          <LoadFailed error={campaign.error} onRetry={() => void campaign.refetch()} retrying={campaign.isFetching} />
        )}
      </div>
    );
  }

  const { campaign: numbers, channels, days, posts } = campaign.data;
  const written = (metric: (typeof NUMBERS)[number]) => (metric === "engagementRate" ? format.share : format.short);
  return (
    <div className="space-y-5">
      {back}
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">
          <bdi>{numbers.title}</bdi>
        </h1>
        <p className="text-muted-foreground">{t("analytics.campaigns.count", { published: numbers.postsPublished, planned: numbers.postsPlanned })}</p>
      </header>

      {posts.length === 0 ? (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t("analytics.campaign.nonePublished")}
            <Button asChild variant="outline" size="sm">
              <Link to="/w/$workspaceId/calendar" params={{ workspaceId }}>
                {t("analytics.campaign.calendar")}
              </Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {NUMBERS.map((metric) => (
              <StatCard key={metric} label={t(`analytics.metric.${metric}`)} value={<Num value={numbers[metric]} format={written(metric)} />} hint={numbers[metric] === null ? t("analytics.notGiven.long") : undefined} />
            ))}
          </div>

          <SeriesChart
            title={t("analytics.campaign.byDay")}
            note={t("analytics.campaign.byDay.note")}
            kind="line"
            points={days.map((day) => ({ ...day, x: day.day }))}
            series={[
              { key: "reach", label: t("analytics.metric.reach") },
              { key: "engagements", label: t("analytics.metric.engagements") },
            ]}
            xLabel={t("analytics.chart.day")}
            formatX={format.day}
            formatY={format.short}
            formatValue={format.whole}
          />

          <Panel title={t("analytics.campaign.byChannel")}>
            <Table density="compact">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("analytics.col.channel")}</TableHead>
                  <TableHead className="text-end">{t("analytics.metric.posts")}</TableHead>
                  {NUMBERS.map((metric) => (
                    <TableHead key={metric} className="text-end">
                      {t(`analytics.metric.${metric}`)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {channels.map((channel) => (
                  <TableRow key={channel.channel}>
                    <TableRowHeader>{t(`brief.channel.${channel.channel}`)}</TableRowHeader>
                    <TableCell className="text-end tabular-nums">{format.whole(channel.posts)}</TableCell>
                    {NUMBERS.map((metric) => (
                      <TableCell key={metric} className="text-end">
                        <Num value={channel[metric]} format={written(metric)} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>

          <Panel title={t("analytics.campaign.posts")} note={t("analytics.best.note")}>
            <ul className="-mx-2">
              {posts.map((post) => (
                <PostLine key={post.id} workspaceId={workspaceId} post={post} />
              ))}
            </ul>
          </Panel>
        </>
      )}
    </div>
  );
}
