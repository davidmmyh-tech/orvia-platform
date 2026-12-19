import { formatNumber } from "@orvistra/content";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ListChecks } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { Me } from "@/lib/session";
import { type ChatAccess, ChatPage } from "@/modules/chat";
import { CampaignStateBadge } from "../../shared/campaign-state-badge";
import { DeleteCampaignDialog } from "./delete-campaign.dialog";
import { SummaryDialog } from "./summary.dialog";
import { useCampaign } from "./use-campaign";

type Account = Me["accounts"][number];
type ReplyActions = Parameters<typeof ChatPage>[0]["replyActions"];

/**
 * A campaign's page (ai-and-chat.md, Campaigns), edge to edge in the shell (`flush`): its name,
 * what it used, its working summary and its chat. UI only; see useCampaign.
 */
export function CampaignPage({
  workspaceId,
  campaignId,
  account,
  replyActions,
  planOpen = false,
}: {
  workspaceId: string;
  campaignId: string;
  account: Account;
  /** What a person can do with a saved reply (rating it), handed on to the chat. */
  replyActions?: ReplyActions;
  /** The campaign's plan can be opened (the team is on). */
  planOpen?: boolean;
}) {
  const { t, locale } = useT();
  const { campaign, notFound, access, refresh, remove } = useCampaign(workspaceId, campaignId);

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
    <div className="flex min-h-96 flex-1 flex-col lg:min-h-0">
      <header className="flex min-h-14 flex-wrap items-center gap-x-2 gap-y-1 border-b px-4 py-2 lg:px-8">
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
      <ChatPage
        workspaceId={workspaceId}
        conversationId={data.conversationId}
        account={account}
        access={access satisfies ChatAccess}
        onExchange={refresh}
        replyActions={replyActions}
      />
    </div>
  );
}

/** The page's padding, for the states that are not the chat (the shell gives a flush page none). */
function Shell({ children }: { children: ReactNode }) {
  return <div className="px-6 py-6 lg:px-8">{children}</div>;
}
