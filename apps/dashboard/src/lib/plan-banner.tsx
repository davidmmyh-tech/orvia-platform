import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { useT } from "./i18n";
import type { Me } from "./session";

const DAY_MS = 24 * 60 * 60 * 1000;
/** The trial's banner shows in its last days only. */
const TRIAL_BANNER_DAYS = 3;

/**
 * Above every page of an account (trial-and-limits.md): the trial's end in its last 3 days, or that
 * the account has no plan. The owner gets the way to choose one. Text from the billing module's
 * messages (`billing.banner.*`). UI only.
 */
export function PlanBanner({
  account,
  now = new Date(),
}: {
  account: Me["accounts"][number];
  now?: Date;
}) {
  const { t, locale } = useT();
  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long", numberingSystem: "latn" }).format(
      new Date(iso),
    );
  if (account.deletionScheduledFor) return null;
  const endsSoon =
    account.plan === "trial" &&
    account.trialEndsAt != null &&
    new Date(account.trialEndsAt).getTime() - now.getTime() <= TRIAL_BANNER_DAYS * DAY_MS;
  if (!endsSoon && account.plan !== "none") return null;
  return (
    <Alert variant={endsSoon ? "warning" : "default"} className="mb-6">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>
          {endsSoon
            ? t("billing.banner.trial", { date: date(account.trialEndsAt!) })
            : t("billing.banner.none")}
        </span>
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
