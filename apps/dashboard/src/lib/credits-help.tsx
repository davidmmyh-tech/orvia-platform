import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useOnSale } from "./add-ons-query";
import { useT } from "./i18n";
import { linesQuery } from "./lines-query";
import { AskOwner, ChoosePlan } from "./plan-banner";

type Account = { id: string; role: string; plan: string };

/**
 * The ways on for an account short of AI credits (billing/customize-a-plan.md, Low credits): the
 * owner tops up once, or gets more every month; on a free account they choose a plan. Anyone else
 * is told who can, and with no plan can ask them. Only what is on sale is offered. UI only.
 */
export function CreditsWays({ account }: { account: Account }) {
  const { t } = useT();
  const owner = account.role === "owner";
  const free = account.plan === "none";
  const pack = useOnSale(account.id, "aiCredits", owner);
  const lines = useQuery({ ...linesQuery(account.id), enabled: owner && !free });
  if (!owner) return free ? <AskOwner accountId={account.id} /> : <span className="text-muted-foreground">{t("billing.credits.askOwner")}</span>;
  const monthly = !free && !!lines.data?.open && lines.data.credits?.offer != null && lines.data.credits.unavailable === null;
  return (
    <span className="flex flex-wrap gap-2">
      {pack && (
        <Button asChild size="sm" variant="outline">
          <Link to="/accounts/$accountId/billing" params={{ accountId: account.id }} search={{ buy: "aiCredits" }}>
            {t("billing.credits.topUp")}
          </Link>
        </Button>
      )}
      {monthly && (
        <Button asChild size="sm" variant="outline">
          <Link to="/accounts/$accountId/billing/customize" params={{ accountId: account.id }}>
            {t("billing.credits.moreMonthly")}
          </Link>
        </Button>
      )}
      {free ? <ChoosePlan accountId={account.id} /> : !pack && !monthly && !lines.isPending && <ChoosePlan accountId={account.id} label="billing.change" />}
    </span>
  );
}

/** That the credits are low, or used up, with the ways on; nothing while there are enough. `low` is the API's answer. */
export function CreditsHelp({ account }: { account: Account & { usage: { credits: { low: boolean; monthly: number; packs: number } } } }) {
  const { t } = useT();
  const { low, monthly, packs } = account.usage.credits;
  if (!low) return null;
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold">{t(monthly + packs > 0 ? "billing.credits.low" : "billing.credits.out")}</p>
      <CreditsWays account={account} />
    </div>
  );
}
