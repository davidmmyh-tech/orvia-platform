import { formatNumber } from "@orvistra/content";
import { CreditsWays } from "../credits-help";
import { useT } from "../i18n";
import { creditsLeft } from "../limits";
import type { Me } from "../session";

/**
 * The one line beside a button that starts paid work (ai-and-chat.md, Proposals; plan-and-tasks.md):
 * what pressing it does and costs, and the AI credits the account has left, from `me`. `confirm`
 * beside the chat's Confirm, `plan` beside Approve the plan, `ask` beside Ask for a plan,
 * `changes` beside sending a draft back. With none left, the ways to more are under it. Nothing
 * is said of the balance while it is unlimited or not known. UI only.
 */
export function CostNote({ kind, account, className }: { kind: "confirm" | "plan" | "ask" | "changes"; account: Me["accounts"][number] | undefined; className?: string }) {
  const { t, locale } = useT();
  const left = account ? creditsLeft(account) : null;
  return (
    <div className={`space-y-2 text-[13px] text-muted-foreground ${className ?? ""}`}>
    <p>
      {t(`flow.cost.${kind}`)}
      {left !== null && <span className={left === 0 ? "font-semibold text-error" : "font-medium text-foreground"}> {left === 0 ? t("flow.cost.none") : t("flow.cost.left", { count: formatNumber(left, locale) })}</span>}
    </p>
    {account && left === 0 && <CreditsWays account={account} />}
    </div>
  );
}
