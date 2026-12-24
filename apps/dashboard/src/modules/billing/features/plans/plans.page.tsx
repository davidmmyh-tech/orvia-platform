import { errorKeyOf } from "@orvistra/api-client/form";
import { billingPeriods, periodDiscount, CURRENCY } from "@orvistra/content";
import { type PackageFact, packageFacts } from "@orvistra/content/billing";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import type { Subscription } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";
import { SubscribeDialog } from "./subscribe.dialog";
import { usePlans } from "./use-plans";

/**
 * Choosing a package and period, at the prices the API answers (EGP).
 * With a live plan, a choice switches at renewal. The owner only. UI only; see usePlans.
 */
export function PlansPage({
  accountId,
  chosen,
  onDone,
}: {
  accountId: string;
  /** Chosen on the landing: its payment opens at once, when it is on sale for that period. */
  chosen?: ChosenPlan;
  onDone: (subscription: Subscription) => void;
}) {
  const { t } = useT();
  const { money, date, text } = useBillingFormat();
  const { state, packages, live, period, setPeriod } = usePlans(accountId, chosen);

  /** One thing a package includes, in words: the same list the landing's cards show (packageFacts). */
  const factText = (fact: PackageFact): string => {
    switch (fact.kind) {
      case "marketing":
      case "ownDomain":
        return t(`billing.plans.fact.${fact.kind}`);
      case "websites":
      case "customDesigns":
        return t(`billing.plans.fact.${fact.kind}`, { count: fact.count });
      case "rollover":
        return t("billing.plans.fact.rollover", { count: fact.cap });
      default:
        return t("billing.plans.fact.limit", {
          name: t(`billing.limits.${fact.kind}`),
          value: fact.max === null ? t("billing.limits.unlimited") : fact.max,
        });
    }
  };

  const failed = state.error ?? packages.error;
  if (failed) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{t(errorKeyOf(failed))}</AlertDescription>
      </Alert>
    );
  }
  if (!state.data || !packages.data) return <PageLoader label={t("billing.loading")} />;
  const { subscriptionsOpen, paymentsOpen, simulated } = state.data;
  const vatNote = packages.data.vatNote;
  const renewsOn = live?.currentPeriod ? date(live.currentPeriod.endsAt) : null;
  // Switching needs a plan that renews; new subscriptions need the flag on.
  const blocked = live
    ? live.status === "pending_payment"
      ? t("billing.plans.pending")
      : live.cancelAtPeriodEnd
        ? t("billing.plans.ending")
        : null
    : !subscriptionsOpen
      ? t("billing.plans.closed")
      : !paymentsOpen
        ? t("billing.plans.unavailable")
        : null;
  const offered = billingPeriods.filter((p) =>
    packages.data.packages.some((pkg) => pkg.prices.some((price) => price.period === p)),
  );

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
      {packages.data.packages.length === 0 && <p>{t("billing.plans.none")}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {packages.data.packages.map((pkg) => {
          const price = pkg.prices.find((p) => p.period === period);
          const discount = periodDiscount(pkg.prices, period);
          const current = live?.package.id === pkg.id && live.period === period;
          const next =
            live?.scheduledChange?.package.id === pkg.id && live.scheduledChange.period === period;
          return (
            <Card key={pkg.id}>
              <CardContent className="flex h-full flex-col gap-4 pt-6">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-semibold">{text(pkg.name)}</h2>
                  {current && <Badge variant="ok">{t("billing.plans.current")}</Badge>}
                  {next && <Badge variant="info">{t("billing.plans.next")}</Badge>}
                </div>
                <p className="text-muted-foreground">{text(pkg.description)}</p>
                {price ? (
                  <p className="text-2xl font-semibold">
                    {money(price.amount, price.currency)}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      {t(`billing.per.${period}`)}
                    </span>
                  </p>
                ) : (
                  <p className="text-muted-foreground">{t("billing.plans.notOffered")}</p>
                )}
                {discount && (
                  <Badge variant="ok">
                    {t("billing.plans.save", { percent: discount.percent })}
                  </Badge>
                )}
                <ul aria-label={t("billing.limits.title")} className="flex flex-col gap-2 text-sm">
                  {packageFacts(pkg).map((fact) => (
                    <li key={fact.kind} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                      {factText(fact)}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto">
                  {price && !current && !next && !blocked && (
                    <SubscribeDialog
                      accountId={accountId}
                      packageId={pkg.id}
                      packageName={text(pkg.name)}
                      period={period}
                      price={money(price.amount, price.currency)}
                      renewsOn={renewsOn}
                      simulated={simulated}
                      vatNote={vatNote ? text(vatNote) : null}
                      startOpen={chosen?.packageKey === pkg.key && chosen.period === period}
                      onDone={onDone}
                    />
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
