import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { useT } from "./i18n";
import type { Me } from "./session";

/** The pages of the marketing team and social posting (plans/12-package-kinds.md). */
const MARKETING_PAGES = /^\/w\/[^/]+\/(campaigns|team|channels|calendar)(\/|$)/;

/** Whether this page is one the marketing team works on. */
export const isMarketingPage = (pathname: string) => MARKETING_PAGES.test(pathname);

/**
 * Above the marketing pages of an account whose plan leaves the marketing team out: what it made
 * stays readable, new work needs a plan that includes it. The owner gets the way to choose one.
 * With no plan at all the plan banner speaks instead. Text from the billing messages. UI only.
 */
export function MarketingBanner({ account }: { account: Me["accounts"][number] }) {
  const { t } = useT();
  if (account.deletionScheduledFor || account.usage.plan === "none" || account.usage.includesMarketing) return null;
  return (
    <Alert className="mb-6">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{t("billing.banner.noMarketing")}</span>
        {account.role === "owner" && (
          <Button asChild size="sm" variant="outline">
            <Link to="/accounts/$accountId/billing/plans" params={{ accountId: account.id }}>
              {t("billing.banner.choose")}
            </Link>
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
