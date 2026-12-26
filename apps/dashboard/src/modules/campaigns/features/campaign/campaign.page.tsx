import { formatNumber } from "@orvistra/content";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, ListChecks, MessagesSquare } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { CampaignStateBadge } from "../../shared/campaign-state-badge";
import { DeleteCampaignDialog } from "./delete-campaign.dialog";
import { SummaryDialog } from "./summary.dialog";
import { useCampaign } from "./use-campaign";


/**
 * A campaign's page (ai-and-chat.md, Campaigns), edge to edge in the shell (`flush`): its name,
 * what it used and its working summary, with the way to its plan and to its Team
 * chat, where it is talked about (plan 15); then where its work stands (`work`, the team's part,
 * handed in by the route) and its posts on the calendar (plan 17, fix 8). UI only; see useCampaign.
 */
export function CampaignPage({
  workspaceId,
  campaignId,
  planOpen = false,
  work,
}: {
  workspaceId: string;
  campaignId: string;
  /** The campaign's plan can be opened (the team is on). */
  planOpen?: boolean;
  /** Where its work stands: what is being made and what waits for the person, from the team's module. */
  work?: ReactNode;
}) {
  const { t, locale } = useT();
  const { campaign, notFound, remove } = useCampaign(workspaceId, campaignId);

  const back = (
    <Button asChild variant="ghost" size="icon-sm" aria-label={t("campaigns.back")}>
      <Link to="/w/$workspaceId/campaigns" params={{ workspaceId }}>
        <ArrowLeft aria-hidden className="rtl:rotate-180" />
      </Link>
    </Button>
  );

  if (campaign.isPending) return <PageLoader />;
  if (campaign.isError) {
    return (
      <Shell>
        <Alert variant={notFound ? "default" : "destructive"}>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t(notFound ? "campaigns.notFound" : "campaigns.loadFailed")}
            {notFound ? (
              <Button asChild variant="outline" size="sm">
                <Link to="/w/$workspaceId/campaigns" params={{ workspaceId }}>
                  {t("campaigns.back")}
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => void campaign.refetch()}>
                {t("campaigns.retry")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </Shell>
    );
  }

  const data = campaign.data;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b px-4 py-2 lg:px-8">
        {back}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-base font-semibold" dir="auto" title={data.goal}>
              {data.title}
            </h1>
            <CampaignStateBadge state={data.state} />
          </div>
          <p className="text-[13px] text-muted-foreground">
            {t("campaigns.credits", { count: formatNumber(data.creditsUsed, locale) })}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {planOpen && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/w/$workspaceId/campaigns/$campaignId/plan" params={{ workspaceId, campaignId }}>
                <ListChecks aria-hidden />
                {t("campaigns.plan")}
              </Link>
            </Button>
          )}
          <SummaryDialog workspaceId={workspaceId} campaign={data} />
          {data.canDelete && (
            <DeleteCampaignDialog
              pending={remove.pending}
              error={remove.error}
              onDelete={remove.run}
              onClose={remove.reset}
            />
          )}
        </div>
      </header>
      {/* A flush page is as tall as the screen: what is under the header scrolls here. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8 lg:px-8">
        <p className="text-lg" dir="auto">
          {data.goal}
        </p>
        {data.summary && (
          <div className="space-y-1 rounded-2xl border border-border bg-card p-4">
            <p className="text-[13px] font-semibold text-muted-foreground">{t("campaigns.summary.heading")}</p>
            <p className="whitespace-pre-line text-sm" dir="auto">
              {data.summary}
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {/* Its chat is one of the Team chats: it is talked about there. */}
          <Button asChild>
            <Link to="/w/$workspaceId" params={{ workspaceId }} search={{ c: data.conversationId }}>
              <MessagesSquare aria-hidden />
              {t("campaigns.openChat")}
            </Link>
          </Button>
        </div>
        {work}
        {/* Its posts are the calendar's: whether they are there yet is the campaign's own state, the API's answer. */}
        {planOpen && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <h2 className="font-medium">{t("campaigns.calendar.title")}</h2>
              <p className="text-sm text-muted-foreground">{t(data.state === "created" ? "campaigns.calendar.created" : "campaigns.calendar.waiting")}</p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link to="/w/$workspaceId/calendar" params={{ workspaceId }}>
                <CalendarDays aria-hidden />
                {t("campaigns.calendar.open")}
              </Link>
            </Button>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

/** The page's padding, for the states with no campaign to show (the shell gives a flush page none). */
function Shell({ children }: { children: ReactNode }) {
  return <div className="px-6 py-6 lg:px-8">{children}</div>;
}
