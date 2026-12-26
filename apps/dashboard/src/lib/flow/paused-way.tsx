import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { CreditsWays } from "../credits-help";
import { useT } from "../i18n";
import { PlanWay } from "../plan-banner";
import type { Me } from "../session";
import { useWorkspaceAccount } from "./use-workspace-account";

type Account = Me["accounts"][number];

/** The reasons work waits that a person can end: the API counts a task paused for one of them with what needs the person (`needs_you`). */
export const PERSON_ENDS = ["credits_exhausted", "plan_required", "brief_incomplete"] as const;
export type PersonEnds = (typeof PERSON_ENDS)[number];
export const personEnds = (reason: string | null | undefined): reason is PersonEnds => (PERSON_ENDS as readonly string[]).includes(reason ?? "");

/**
 * Where a notice's button about paused work leads for this person, or null when the way on is not theirs:
 * credits are bought by the owner (billing opens for an admin too), a plan is chosen by the owner,
 * the brief is finished by the owner and admins. Pure.
 */
export function pausedTarget(reason: PersonEnds, account: Account): { to: "/accounts/$accountId/billing"; buy: boolean } | { to: "/accounts/$accountId/billing/plans" } | { to: "/w/$workspaceId/brief" } | null {
  if (reason === "credits_exhausted") return account.role === "member" ? null : { to: "/accounts/$accountId/billing", buy: account.role === "owner" };
  if (reason === "plan_required") return account.role === "owner" ? { to: "/accounts/$accountId/billing/plans" } : null;
  return account.role === "member" ? null : { to: "/w/$workspaceId/brief" };
}

/**
 * The way on from work that waits for something the person can end (plan-and-tasks.md, Running the
 * tasks): credits to add, a plan to choose, the brief to finish. Who may do it gets the button;
 * anyone else is told who can (with no plan, they can ask the owner). Nothing for another reason,
 * or until the account is known. UI only.
 */
export function PausedWay({ workspaceId, reason }: { workspaceId: string; reason: string | null }) {
  const wanted = personEnds(reason);
  const account = useWorkspaceAccount(workspaceId, wanted);
  if (!wanted || !account) return null;
  return <Way workspaceId={workspaceId} reason={reason} account={account} />;
}

function Way({ workspaceId, reason, account }: { workspaceId: string; reason: PersonEnds; account: Account }) {
  const { t } = useT();
  if (reason === "credits_exhausted") return <CreditsWays account={account} />;
  if (reason === "plan_required") return <PlanWay account={account} />;
  if (!pausedTarget(reason, account)) return <p className="text-[13px] text-muted-foreground">{t("flow.pause.brief.managers")}</p>;
  return (
    <Button asChild size="sm" variant="outline">
      <Link to="/w/$workspaceId/brief" params={{ workspaceId }}>
        {t("flow.pause.brief.open")}
      </Link>
    </Button>
  );
}
