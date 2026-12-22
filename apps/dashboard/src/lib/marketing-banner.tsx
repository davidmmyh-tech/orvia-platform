import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { useT } from "./i18n";
import { AskOwner, ChoosePlan } from "./plan-banner";
import type { Me } from "./session";

/** The pages where a workspace goes live on social: connecting accounts, and scheduling posts (billing/free-account.md). */
const GO_LIVE_PAGES = /^\/w\/[^/]+\/(channels|calendar)(\/|$)/;

/** Whether this page is one where the account goes live on social. */
export const isGoLivePage = (pathname: string) => GO_LIVE_PAGES.test(pathname);

/**
 * Above the pages where the account goes live on social, when it may not (`usage.includesMarketing`
 * false): connecting accounts and posting need a plan that includes marketing. With no plan the
 * owner chooses one and anyone else can ask the owner; on a plan without marketing the owner
 * changes it. Everything else (the team, drafts) is never refused here. Text from the billing
 * messages. UI only.
 */
export function MarketingBanner({ account }: { account: Me["accounts"][number] }) {
  const { t } = useT();
  if (account.deletionScheduledFor || account.usage.includesMarketing) return null;
  const noPlan = account.plan === "none";
  const owner = account.role === "owner";
  return (
    <Alert className="mb-6">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{t("billing.banner.goLive")}</span>
        {owner ? (
          <ChoosePlan accountId={account.id} label={noPlan ? "billing.banner.choose" : "billing.change"} />
        ) : noPlan ? (
          <AskOwner accountId={account.id} />
        ) : (
          <span>{t("billing.banner.ownerChooses")}</span>
        )}
      </AlertDescription>
    </Alert>
  );
}
