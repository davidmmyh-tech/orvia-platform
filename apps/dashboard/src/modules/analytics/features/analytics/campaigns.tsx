import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { Link } from "@tanstack/react-router";
import { Megaphone } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Scope } from "../../shared/analytics.service";
import { LoadFailed, Num } from "../../shared/parts";
import { useAnalyticsFormat } from "../../shared/use-analytics-format";
import { useCampaigns } from "./use-analytics";

const NUMBERS = ["reach", "impressions", "engagements", "engagementRate", "clicks"] as const;
const COLUMNS = NUMBERS.length + 2;

/**
 * The Campaigns tab (social-analytics.md, The pages): each campaign that has posts, with how many
 * went out in the period and the sum of their numbers. A campaign opens its own page. UI only.
 */
export function CampaignsTab({ workspaceId, scope }: { workspaceId: string; scope: Scope }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const campaigns = useCampaigns(workspaceId, scope);
  if (campaigns.isError) return <LoadFailed error={campaigns.error} onRetry={() => void campaigns.refetch()} retrying={campaigns.isFetching} />;
  return (
    <Table aria-busy={campaigns.isFetching} aria-label={t("analytics.tab.campaigns")}>
      <TableHeader>
        <TableRow>
          <TableHead>{t("analytics.col.campaign")}</TableHead>
          <TableHead>{t("analytics.campaigns.published")}</TableHead>
          {NUMBERS.map((metric) => (
            <TableHead key={metric} className="text-end">
              {t(`analytics.metric.${metric}`)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {campaigns.isPending ? (
          <TableLoadingRows rows={4} columns={COLUMNS} />
        ) : campaigns.data.campaigns.length === 0 ? (
          <TableEmpty colSpan={COLUMNS} icon={<Megaphone aria-hidden />} title={t("analytics.campaigns.none")} description={t("analytics.campaigns.none.next")} />
        ) : (
          campaigns.data.campaigns.map((campaign) => (
            <TableRow key={campaign.campaignId}>
              <TableRowHeader className="max-w-72">
                <Link to="/w/$workspaceId/analytics/campaigns/$campaignId" params={{ workspaceId, campaignId: campaign.campaignId }} className="rounded-sm font-medium outline-none hover:underline focus-visible:outline-2 focus-visible:outline-primary">
                  <bdi>{campaign.title}</bdi>
                </Link>
              </TableRowHeader>
              <TableCell className="whitespace-nowrap tabular-nums">{campaign.postsPublished === 0 ? <span className="text-muted-foreground">{t("analytics.campaigns.nonePublished", { planned: campaign.postsPlanned })}</span> : t("analytics.campaigns.count", { published: campaign.postsPublished, planned: campaign.postsPlanned })}</TableCell>
              {NUMBERS.map((metric) => (
                <TableCell key={metric} className="text-end">
                  <Num value={campaign[metric]} format={metric === "engagementRate" ? format.share : format.short} />
                </TableCell>
              ))}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}
