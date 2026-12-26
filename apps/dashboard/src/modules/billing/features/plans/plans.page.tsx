import { errorKeyOf } from "@orvistra/api-client/form";
import { billingPeriods, CURRENCY } from "@orvistra/content";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { PlanCard } from "./plan-card";
import { usePlans } from "./use-plans";

/** The kinds a package on sale can be, as the API answers them (`kind`). */
const KINDS = ["marketing", "website", "bundle"] as const;
/** From this many packages, of more than one kind, the person can narrow them to a kind (the landing's pricing does the same). */
const FILTER_FROM = 4;
/** Columns for the number of packages shown: up to four sit in one row; more wrap in rows of three. */
const gridFor = (count: number): string =>
  count === 4 ? "md:grid-cols-2 xl:grid-cols-4" : count === 2 ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3";

/**
 * Choosing a package and period, at the prices the API answers (EGP).
 * A card leads to customising that package, to buy it or to change a live plan. The owner only. UI only; see usePlans.
 */
export function PlansPage({
  accountId,
  chosen,
}: {
  accountId: string;
  /** What was being customised: its period is the one shown, and what was added goes along. */
  chosen?: ChosenPlan;
}) {
  const { t } = useT();
  const { state, packages, live, period, setPeriod } = usePlans(accountId, chosen);
  const [kind, setKind] = useState<"all" | (typeof KINDS)[number]>("all");

  const failed = state.error ?? packages.error;
  if (failed) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{t(errorKeyOf(failed))}</AlertDescription>
      </Alert>
    );
  }
  if (!state.data || !packages.data) return <PageLoader label={t("billing.loading")} />;
  const { subscriptionsOpen, paymentsOpen } = state.data;
  // A change needs a plan that goes on and a next period not paid yet; new subscriptions need the flag on.
  const blocked = live
    ? live.status === "pending_payment"
      ? t("billing.plans.pending")
      : live.cancelAtPeriodEnd
        ? t("billing.plans.ending")
        : live.nextPeriod
          ? t("billing.next.locked")
          : null
    : !subscriptionsOpen
      ? t("billing.plans.closed")
      : !paymentsOpen
        ? t("billing.plans.unavailable")
        : null;
  const all = packages.data.packages;
  const offered = billingPeriods.filter((p) => all.some((pkg) => pkg.prices.some((price) => price.period === p)));
  const kinds = KINDS.filter((value) => all.some((pkg) => pkg.kind === value));
  const filtered = all.length >= FILTER_FROM && kinds.length > 1;
  const shown = filtered && kind !== "all" ? all.filter((pkg) => pkg.kind === kind) : all;

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <Link
          to="/accounts/$accountId/billing"
          params={{ accountId }}
          className="text-[13px] font-semibold underline-offset-4 hover:underline"
        >
          {t("billing.plans.back")}
        </Link>
        <h1 className="font-display text-3xl font-semibold">{t("billing.plans.title")}</h1>
        <p className="text-muted-foreground">
          {t("billing.plans.description", { currency: CURRENCY })}
        </p>
      </div>
      {blocked && (
        <Alert variant="warning">
          <AlertDescription>{blocked}</AlertDescription>
        </Alert>
      )}
      {filtered && (
        <div role="group" aria-label={t("billing.plans.kind")} className="flex flex-wrap gap-2">
          {(["all", ...kinds] as const).map((value) => (
            <Button key={value} variant={value === kind ? "default" : "outline"} size="sm" aria-pressed={value === kind} onClick={() => setKind(value)}>
              {t(`billing.plans.kind.${value}`)}
            </Button>
          ))}
        </div>
      )}
      {offered.length > 1 && (
        <div role="group" aria-label={t("billing.plans.period")} className="flex flex-wrap gap-2">
          {offered.map((p) => (
            <Button
              key={p}
              variant={p === period ? "default" : "outline"}
              size="sm"
              aria-pressed={p === period}
              onClick={() => setPeriod(p)}
            >
              {t(`billing.period.${p}`)}
            </Button>
          ))}
        </div>
      )}
      {all.length === 0 && <p>{t("billing.plans.none")}</p>}
      <div className={`grid gap-4 ${gridFor(shown.length)}`}>
        {shown.map((pkg) => (
          <PlanCard
            key={pkg.id}
            accountId={accountId}
            pkg={pkg}
            period={period}
            current={live?.package.id === pkg.id && live.period === period}
            next={live?.scheduledChange?.package.id === pkg.id && live.scheduledChange.period === period}
            blocked={blocked !== null}
            carry={chosen}
          />
        ))}
      </div>
    </section>
  );
}
