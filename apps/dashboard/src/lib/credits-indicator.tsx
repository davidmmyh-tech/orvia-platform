import { formatNumber } from "@orvistra/content";
import { Button } from "@orvistra/ui/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { useOnSale } from "./add-ons-query";
import { useT } from "./i18n";
import { creditsLeft } from "./limits";
import type { Me } from "./session";

/**
 * The AI credits the account has left, in the top bar (add-ons-and-credits.md). Its tooltip says
 * how they split: this month's and packs. It opens billing; for the owner, with credit packs to buy
 * (`?buy=aiCredits`). UI only.
 */
export function CreditsIndicator({ account }: { account: Me["accounts"][number] }) {
  const { t, locale } = useT();
  const n = (value: number) => formatNumber(value, locale);
  const left = creditsLeft(account);
  const { credits } = account.usage;
  const owner = left !== null && account.role === "owner";
  // "Buy more" only while credit packs are on sale to the account.
  const buys = useOnSale(account.id, "aiCredits", owner) && owner;
  const text = left === null ? t("nav.credits.unlimited") : t("nav.credits", { count: n(left) });
  const link = (
    <Button asChild variant="ghost" size="sm" className={left === 0 ? "text-error" : undefined}>
      <Link
        to="/accounts/$accountId/billing"
        params={{ accountId: account.id }}
        search={buys ? { buy: "aiCredits" } : {}}
        aria-label={text}
      >
        <Sparkles aria-hidden />
        {/* On a phone the bar has room for the number only; the link keeps its full name. */}
        <span className="sm:hidden">{left === null ? "∞" : n(left)}</span>
        <span className="hidden sm:inline">{text}</span>
      </Link>
    </Button>
  );
  if (left === null) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent>
        <p>{t("nav.credits.split", { monthly: n(credits.monthly), packs: n(credits.packs) })}</p>
        <p>{t("nav.credits.perAction")}</p>
        {buys && <p>{t("nav.credits.buy")}</p>}
      </TooltipContent>
    </Tooltip>
  );
}
