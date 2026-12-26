import { errorKeyOf } from "@orvistra/api-client/form";
import { formatNumber } from "@orvistra/content";
import { PlanCustomizer, type PlanItem, PlanItems, PlanPayments } from "@orvistra/ui/app/plan-customizer";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Label } from "@orvistra/ui/ui/label";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { useExtraText } from "@/lib/use-extra-text";
import type { PublicPackages, SubscriptionQuote } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";
import { Deal } from "./deal";
import { PlanHead } from "./plan-head";
import { amountOf, EXTRA_FEATURES, type ExtraFeature } from "./purchase.rules";
import { usePurchase } from "./use-purchase";

type Props = {
  accountId: string;
  pkg: PublicPackages["packages"][number];
  chosen: ChosenPlan;
  /** The last step after choosing on the landing: what was chosen, to pay; "Change" opens the choices. */
  review: boolean;
  simulated: boolean;
  vatNote: string | null;
  onChange: (chosen: ChosenPlan) => void;
  onEdit: () => void;
  onPaid: () => void;
};

/** Buying a first plan: the package, what is added to it, and the one payment, made from here. UI only; see usePurchase. */
export function Purchase({ accountId, pkg, chosen, review, simulated, vatNote, onChange, onEdit, onPaid }: Props) {
  const { t } = useT();
  const { money, text } = useBillingFormat();
  const extra = useExtraText();
  const page = usePurchase({ accountId, pkg, chosen, onChange, onPaid });
  const { quote, extras, settled } = page;
  const data = quote.data;
  const { period } = chosen;
  const plan = pkg.prices.find((price) => price.period === period)!;
  const credits = (blocks: number) => blocks * (pkg.extras.aiCredits?.credits ?? 0);
  const added = (feature: ExtraFeature) => (feature === "aiCredits" ? extra.credits(credits(extras.aiCredits)) : extra.places(feature, extras[feature]));
  // What the package does not offer, or the API says is not for this account, is not on the page.
  const offered = EXTRA_FEATURES.filter((feature) => pkg.extras[feature] && !data?.offers.find((offer) => offer.feature === feature)?.unavailable);

  const items = offered.map((feature): PlanItem => {
    const shared = { id: `add-${feature}`, label: t(`billing.lines.kind.${feature}`), chosen: added(feature), disabled: page.paying };
    if (feature === "aiCredits") {
      const { monthlyPrice, credits: size, max } = pkg.extras.aiCredits!;
      return { ...shared, price: extra.eachCredits(monthlyPrice, size), value: extras.aiCredits * size, onChange: (value) => page.setCount(feature, value / size), max: max * size, step: size };
    }
    const { monthlyPrice, max } = pkg.extras[feature]!;
    return { ...shared, price: extra.eachPlace(monthlyPrice), note: data ? extra.covers(feature, data.covered[feature]) : null, value: extras[feature], onChange: (value) => page.setCount(feature, value), max };
  });
  // Before the first answer there is no amount: never one this page worked out.
  const amount = (value: number | undefined) => (value === undefined ? "…" : money(value, plan.currency));
  const total = amount(data?.total);

  return (
    <PlanCustomizer
      summaryTitle={t("billing.customize.summary")}
      summary={
        <>
          <PlanPayments
            busy={!settled}
            payments={[
              {
                id: "today",
                title: t("billing.customize.today"),
                lines: [
                  { id: "plan", label: t("billing.customize.planLine", { package: text(pkg.name), period: t(`billing.period.${period}`) }), amount: amount(data?.planAmount) },
                  ...EXTRA_FEATURES.filter((feature) => extras[feature] > 0).map((feature) => ({ id: feature, label: added(feature), amount: amount(data && amountOf(data.lines, feature)) })),
                ],
              },
            ]}
          />
          <p className="text-[13px] text-muted-foreground">
            {t("billing.customize.noRenewal")} {vatNote}
          </p>
          {!review && <Deal deal={settled ? data?.betterDeal : null} currency={plan.currency} period={period} onTake={(deal) => page.takeDeal(deal.packageKey)} />}
          {simulated && (
            <Alert variant="warning">
              <AlertDescription>{t("billing.confirm.test")}</AlertDescription>
            </Alert>
          )}
        </>
      }
      total={{ label: t("billing.customize.toPay"), amount: total, busy: !settled }}
      action={
        <div className="space-y-3">
          {page.error != null && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{t(errorKeyOf(page.error))}</AlertDescription>
            </Alert>
          )}
          <Button
            className="w-full"
            loading={page.paying}
            // Pays only an amount the API has just answered.
            disabled={!settled}
            onClick={page.pay}
          >
            {data ? t("billing.confirm.pay", { price: total }) : t("billing.customize.working")}
          </Button>
        </div>
      }
    >
      {review ? (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold">{text(pkg.name)}</h2>
              <p className="text-muted-foreground">{text(pkg.description)}</p>
            </div>
            <Button variant="outline" size="sm" disabled={page.paying} onClick={onEdit}>
              {t("billing.customize.edit")}
            </Button>
          </div>
          <ul className="space-y-1 text-sm">
            <li>{t(`billing.period.${period}`)}</li>
            {EXTRA_FEATURES.filter((feature) => extras[feature] > 0).map((feature) => (
              <li key={feature}>{added(feature)}</li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <PlanHead accountId={accountId} pkg={pkg} period={period} onPeriod={page.setPeriod} carry={chosen} disabled={page.paying} />
          {items.length > 0 && <PlanItems items={items} less={t("billing.stepper.less")} more={t("billing.stepper.more")} />}
        </>
      )}
      {quote.error != null && (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t(errorKeyOf(quote.error))}
            <Button variant="outline" size="sm" onClick={() => quote.refetch()}>
              {t("common.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {data && data.workspaces.some((workspace) => !workspace.stays) && <WhoStays quote={data} onKeep={page.setKeep} />}
    </PlanCustomizer>
  );
}

/** Fewer places than workspaces in use: which stay, by name, and that the rest are locked. */
function WhoStays({ quote, onKeep }: { quote: SubscriptionQuote; onKeep: (workspaceId: string, keep: boolean) => void }) {
  const { t, locale } = useT();
  return (
    <fieldset className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <legend className="sr-only">{t("billing.first.keep")}</legend>
      <div className="space-y-1">
        <p className="font-semibold">{t("billing.first.keep")}</p>
        {quote.slotsToKeepAll > 0 && <p className="text-[13px] text-muted-foreground">{t("billing.first.keepAll", { count: formatNumber(quote.slotsToKeepAll, locale) })}</p>}
      </div>
      <ul className="divide-y rounded-md border">
        {quote.workspaces.map((workspace) => (
          <li key={workspace.id} className="flex flex-wrap items-center gap-3 p-3">
            <Checkbox id={`first-keep-${workspace.id}`} checked={workspace.stays} onCheckedChange={(keep) => onKeep(workspace.id, keep === true)} />
            <Label htmlFor={`first-keep-${workspace.id}`} className="font-normal">
              {workspace.name}
            </Label>
            <span className="ms-auto text-[13px] text-muted-foreground">{t(workspace.stays ? "billing.first.stays" : "billing.first.locks")}</span>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
