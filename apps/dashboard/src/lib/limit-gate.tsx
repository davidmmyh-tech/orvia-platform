import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ShoppingCart } from "lucide-react";
import type { ReactNode } from "react";
import { useOnSale } from "./add-ons-query";
import { useT } from "./i18n";
import { addBlockedBy, type CountedFeature } from "./limits";
import type { Me } from "./session";

/**
 * The add button (`children`) while the account can add one more `feature`. At its limit, the
 * owner gets "Buy more" (people: billing, with that add-on's dialog open; a workspace: "Customize
 * your plan", as it is a renewing line, not an add-on), disabled with why while it is not
 * on sale; others a disabled button and why; with no plan, the owner gets "Choose a plan". UI only.
 */
export function LimitGate({
  account,
  feature,
  children,
}: {
  account: Me["accounts"][number];
  feature: CountedFeature;
  children: ReactNode;
}) {
  const { t } = useT();
  const blocked = addBlockedBy(account, feature);
  const owner = account.role === "owner";
  const forSale = useOnSale(account.id, feature, owner && blocked === "limit");
  if (!blocked) return children;
  if (owner && blocked === "limit" && !forSale) return <Disabled reason={t("limits.notOnSale")} />;
  if (owner) {
    return (
      <Button asChild>
        {blocked === "limit" ? (
          <Link
            {...(feature === "workspaces"
              ? { to: "/accounts/$accountId/billing/customize", params: { accountId: account.id } }
              : { to: "/accounts/$accountId/billing", params: { accountId: account.id }, search: { buy: feature } })}
          >
            <ShoppingCart aria-hidden />
            {t("limits.buyMore")}
          </Link>
        ) : (
          <Link to="/accounts/$accountId/billing/plans" params={{ accountId: account.id }}>
            {t("limits.choosePlan")}
          </Link>
        )}
      </Button>
    );
  }
  return <Disabled reason={blocked === "limit" ? t("limits.ownerBuys") : t("limits.ownerChooses")} />;
}

function Disabled({ reason }: { reason: string }) {
  const { t } = useT();
  return (
    <div className="flex flex-col items-end gap-1 text-end">
      <Button disabled>{t("limits.buyMore")}</Button>
      <p className="max-w-64 text-[13px] text-muted-foreground">{reason}</p>
    </div>
  );
}
