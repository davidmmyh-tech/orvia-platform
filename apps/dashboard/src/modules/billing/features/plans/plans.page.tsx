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
import { useState } from "react";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import type { Subscription } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";
import { SubscribeDialog } from "./subscribe.dialog";
import { usePlans } from "./use-plans";

/** The kinds a package on sale can be, as the API answers them (`kind`). */
const KINDS = ["marketing", "website", "bundle"] as const;
/** From this many packages, of more than one kind, the person can narrow them to a kind (the landing's pricing does the same). */
const FILTER_FROM = 4;
/** A card shows this many lines of what it includes; the rest open in place. */
const FACTS_SHOWN = 6;
/** Columns for the number of packages shown: up to four sit in one row; more wrap in rows of three. */
const gridFor = (count: number): string =>
  count === 4 ? "md:grid-cols-2 xl:grid-cols-4" : count === 2 ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3";

/** What a package includes: its first lines, and the rest opened in place. */
function Facts({ lines }: { lines: { key: string; text: string }[] }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  // One line over the limit is shown rather than hidden behind a button.
  const long = lines.length > FACTS_SHOWN + 1;
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label={t("billing.limits.title")} className="flex flex-col gap-2 text-sm">
        {(long && !open ? lines.slice(0, FACTS_SHOWN) : lines).map((line) => (
          <li key={line.key} className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
            {line.text}
          </li>
        ))}
      </ul>
      {long && (
        <Button variant="link" size="sm" className="h-auto self-start p-0" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t("billing.plans.facts.less") : t("billing.plans.facts.all", { count: lines.length })}
        </Button>
      )}
    </div>
  );
}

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
  const [kind, setKind] = useState<"all" | (typeof KINDS)[number]>("all");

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
        {shown.map((pkg) => {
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
                <Facts lines={packageFacts(pkg).map((fact) => ({ key: fact.kind, text: factText(fact) }))} />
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
