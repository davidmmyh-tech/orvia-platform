import { formatNumber } from "@orvistra/content";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useT } from "@/lib/i18n";
import { CampaignStateBadge } from "../../shared/campaign-state-badge";
import type { Me } from "@/lib/session";
import { campaignsQuery } from "../../shared/campaigns-queries";
import { StartCampaignDialog } from "./start-campaign.dialog";

type Account = Me["accounts"][number];

/**
 * A workspace's campaigns (ai-and-chat.md, Campaigns), newest first, and the way to start one:
 * its goal, which opens in the Team chat (the one way to a plan). Starting waits for the
 * workspace's brief and for chat to be on; what exists stays readable.
 */
export function CampaignsPage({ workspaceId, account }: { workspaceId: string; account: Account }) {
  const { t, locale } = useT();
  const list = useQuery(campaignsQuery(workspaceId));

  if (list.isPending) return <PageLoader />;
  if (list.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t("campaigns.loadFailed")}
          <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
            {t("campaigns.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const { campaigns, replies, briefReady } = list.data;
  const canStart = replies !== "closed" && briefReady;
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", numberingSystem: "latn" });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">{t("campaigns.title")}</h1>
          <p className="max-w-xl text-muted-foreground">{t("campaigns.intro")}</p>
        </div>
        {canStart && <StartCampaignDialog workspaceId={workspaceId} />}
      </header>

      {replies === "closed" && (
        <Alert>
          <AlertDescription>{t("error.ai_chat_closed")}</AlertDescription>
        </Alert>
      )}
      {replies !== "closed" && !briefReady && (
        <Alert variant="warning">
          <AlertTitle>{t("campaigns.prepare.title")}</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t(account.role === "member" ? "campaigns.prepare.member" : "campaigns.prepare.body")}
            {account.role !== "member" && (
              <Button asChild size="sm">
                <Link to="/w/$workspaceId/brief" params={{ workspaceId }}>
                  {t("campaigns.prepare.open")}
                </Link>
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {campaigns.length === 0 ? (
        <div className="rounded-2xl border bg-card px-6 py-10 text-center">
          <h2 className="text-lg font-semibold">{t("campaigns.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-md text-muted-foreground">
            {t(canStart ? "campaigns.empty.body" : "campaigns.empty.waiting")}
          </p>
        </div>
      ) : (
        <ul aria-label={t("campaigns.title")} className="divide-y rounded-2xl border bg-card overflow-clip">
          {campaigns.map((campaign) => (
            <li key={campaign.id}>
              <Link
                to="/w/$workspaceId/campaigns/$campaignId"
                params={{ workspaceId, campaignId: campaign.id }}
                className="flex min-h-16 items-center gap-3 px-4 py-3 outline-none hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium" dir="auto">
                    {campaign.title}
                  </span>
                  <span className="block text-[13px] text-muted-foreground">
                    {t("campaigns.row.meta", {
                      date: dates.format(new Date(campaign.updatedAt)),
                      credits: formatNumber(campaign.creditsUsed, locale),
                    })}
                  </span>
                </span>
                <CampaignStateBadge state={campaign.state} />
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
