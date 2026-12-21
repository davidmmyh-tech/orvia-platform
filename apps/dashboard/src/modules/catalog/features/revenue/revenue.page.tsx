import { PageLoader } from "@orvistra/ui/app/loader";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { formatMoney } from "../../shared/catalog-rules";
import { LoadFailed } from "../../shared/load-failed";
import { Compared, Grid, NumbersHeader, PeriodLine, Section } from "../../shared/numbers";
import { formatCount } from "../../shared/order-rules";
import type { Revenue, RevenueCampaign } from "../../shared/orders.service";
import { CostDialog } from "./cost.dialog";
import { LinesTable } from "./lines.table";
import { useRevenue } from "./use-revenue";

/**
 * What each campaign and channel sold (commerce/revenue.md), for the owner and admins. Every number
 * is the API's, and typed sales are always said to be typed. UI only; see useRevenue.
 */
export function RevenuePage({ workspaceId, websiteLink }: { workspaceId: string; websiteLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  const { state, revenue, costing, setCosting } = useRevenue(workspaceId);
  return (
    <div className="space-y-8">
      <NumbersHeader title={t("revenue.title")} intro={t("revenue.intro")} state={state} />
      {!state.ready && !revenue.data ? null : revenue.isPending ? (
        <PageLoader label={t("revenue.loading")} />
      ) : revenue.isError ? (
        <LoadFailed error={revenue.error} what={t("revenue.loadFailed")} retry={() => void revenue.refetch()} websiteLink={websiteLink} />
      ) : (
        <>
          <RevenueBody workspaceId={workspaceId} revenue={revenue.data} onCost={setCosting} />
          {costing?.campaignId && (
            <CostDialog
              workspaceId={workspaceId}
              campaign={{ id: costing.campaignId, title: costing.title, cost: costing.cost }}
              currency={revenue.data.currency}
              minorUnits={revenue.data.minorUnits}
              onClose={() => setCosting(null)}
            />
          )}
        </>
      )}
    </div>
  );
}

function RevenueBody({ workspaceId, revenue, onCost }: { workspaceId: string; revenue: Revenue; onCost: (campaign: RevenueCampaign) => void }) {
  const { t, locale } = useT();
  const { totals, sources, campaigns, others, currency, minorUnits } = revenue;
  const money = (amount: number) => formatMoney(amount, currency, minorUnits, locale);
  const nothing = campaigns.length === 0 && others.length === 0;
  return (
    <div className="space-y-10">
      <PeriodLine period={revenue.period} />
      <Grid>
        {(["received", "delivered", "paid"] as const).map((key) => (
          <Compared key={key} label={t(`revenue.total.${key}`)} now={totals[key].now} before={totals[key].before} format={money} note={t(`revenue.total.${key}.hint`)} />
        ))}
      </Grid>
      {nothing ? (
        <Alert>
          <AlertDescription>
            {t("revenue.empty")}{" "}
            <Link to="/w/$workspaceId/channels" params={{ workspaceId }} className="underline underline-offset-2">
              {t("revenue.empty.links")}
            </Link>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <Section title={t("revenue.sources")} note={t("revenue.sources.hint")}>
            <Grid>
              {sources.map(({ source, numbers }) => (
                <StatCard key={source} label={t(`orders.source.${source}`)} value={money(numbers.received)} hint={t("revenue.sources.orders", { count: formatCount(numbers.orders, locale) })} />
              ))}
            </Grid>
          </Section>
          <Section title={t("revenue.campaigns")} note={t("revenue.visits.hint")}>
            {campaigns.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("revenue.campaigns.empty")}</p>
            ) : (
              campaigns.map((campaign) => <CampaignPart key={campaign.campaignId ?? campaign.title} workspaceId={workspaceId} campaign={campaign} revenue={revenue} onCost={() => onCost(campaign)} />)
            )}
          </Section>
          {others.length > 0 && (
            <Section title={t("revenue.others")} note={t("revenue.others.hint")}>
              <LinesTable label={t("revenue.others")} lines={others} currency={currency} minorUnits={minorUnits} />
            </Section>
          )}
        </>
      )}
    </div>
  );
}

function CampaignPart({ workspaceId, campaign, revenue, onCost }: { workspaceId: string; campaign: RevenueCampaign; revenue: Revenue; onCost: () => void }) {
  const { t, locale } = useT();
  const { campaignId, title, cost, lines } = campaign;
  const money = (amount: number) => formatMoney(amount, revenue.currency, revenue.minorUnits, locale);
  return (
    <article className="space-y-3" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h3 className="font-medium">
            {campaignId ? (
              <Link to="/w/$workspaceId/campaigns/$campaignId" params={{ workspaceId, campaignId }} className="underline-offset-2 hover:underline">
                <bdi>{title}</bdi>
              </Link>
            ) : (
              <bdi>{title}</bdi>
            )}
          </h3>
          <p className="text-sm text-muted-foreground">
            {campaignId === null
              ? t("revenue.campaign.deleted")
              : cost === null
                ? t("revenue.campaign.noCost")
                : t("revenue.campaign.return", { cost: money(cost), received: money(campaign.receivedSinceStart ?? 0), times: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(campaign.returned ?? 0) })}
          </p>
        </div>
        {campaignId && (
          <Button type="button" variant="outline" size="sm" onClick={onCost}>
            {t(cost === null ? "revenue.cost.add" : "revenue.cost.change")}
          </Button>
        )}
      </div>
      {lines.length === 0 ? <p className="text-sm text-muted-foreground">{t("revenue.campaign.nothing")}</p> : <LinesTable label={title} lines={lines} currency={revenue.currency} minorUnits={revenue.minorUnits} />}
    </article>
  );
}
