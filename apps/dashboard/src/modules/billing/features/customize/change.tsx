import { errorKeyOf } from "@orvistra/api-client/form";
import { formatNumber, MAX_EXTRA_WORKSPACES } from "@orvistra/content";
import { PageLoader } from "@orvistra/ui/app/loader";
import { PlanCustomizer, type PlanItem, PlanItems, PlanPayments } from "@orvistra/ui/app/plan-customizer";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { flagsQuery } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import { useExtraText } from "@/lib/use-extra-text";
import { useBillRows } from "../../shared/bill-lines";
import { linesQuery } from "../../shared/billing-queries";
import type { Lines, PublicPackages, SlotFeature, Subscription } from "../../shared/billing.service";
import { hasCredits } from "../../shared/credits.rules";
import { useBillingFormat } from "../../shared/use-billing-format";
import { Deal } from "./deal";
import { PlanHead } from "./plan-head";
import { RenewalList } from "./renewal-list";
import { type Done, useChange } from "./use-change";

type Props = {
  accountId: string;
  subscription: Subscription;
  packages: PublicPackages["packages"];
  chosen?: ChosenPlan;
  simulated: boolean;
  onDone: (done: Done) => void;
};

/** Changing a live plan, once what it has is known. */
export function Change(props: Props) {
  const { t } = useT();
  const lines = useQuery(linesQuery(props.accountId));
  if (lines.isPending) return <PageLoader label={t("billing.lines.loading")} />;
  if (lines.error)
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t(errorKeyOf(lines.error))}
          <Button variant="outline" size="sm" onClick={() => lines.refetch()}>
            {t("common.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  return <ChangePlan {...props} lines={lines.data} />;
}

/**
 * What the plan has and what the owner wants of it: places are paid for today, for the days left;
 * the package, the period and the credits start with the next payment. Each says which, and the
 * two amounts are apart. UI only; see useChange.
 */
function ChangePlan({ accountId, subscription, packages, chosen, simulated, lines, onDone }: Props & { lines: Lines }) {
  const { t, locale } = useT();
  const { money, date, text } = useBillingFormat();
  const extra = useExtraText();
  const billRows = useBillRows();
  // Hidden until it is known to be on.
  const sites = useQuery(flagsQuery).data?.sites === true;
  const page = useChange({ accountId, subscription, lines, packages, chosen, onDone });
  const { quote, pick, saved, changes, settled } = page;
  const data = quote.data;
  const n = (value: number) => formatNumber(value, locale);
  const pkg = packages.find((each) => each.id === pick.packageId);
  const endsAt = date(subscription.currentPeriod!.endsAt);
  const discard = { packageId: saved.packageId, period: saved.period, workspaces: saved.workspaces, websites: saved.websites, aiCredits: saved.aiCredits };

  const places = (feature: SlotFeature): PlanItem | null => {
    const offer = lines.offers.find((each) => each.feature === feature);
    const charge = lines.open && lines.paymentsOpen && offer?.unavailable === null ? offer.charge : null;
    if (offer?.unavailable === "unlimited" || (!charge && saved[feature] === 0)) return null;
    const notes = [
      extra.covers(feature, data ? data.covered[feature] : lines.covered[feature]),
      saved[feature] > 0 && t("billing.customize.has", { count: n(saved[feature]) }),
    ].filter(Boolean);
    return {
      id: `add-${feature}`,
      label: t(`billing.lines.kind.${feature}`),
      price: charge && offer?.monthlyPrice ? `${extra.eachPlace(offer.monthlyPrice)}. ${t("billing.customize.placeWhen", { price: money(charge.amount, offer.currency), date: endsAt })}` : t("billing.lines.unavailable.not_sold"),
      note: notes.join(". "),
      chosen: extra.places(feature, pick[feature] - saved[feature]),
      value: pick[feature],
      onChange: (value) => page.change({ [feature]: value }),
      min: saved[feature],
      max: charge ? saved[feature] + MAX_EXTRA_WORKSPACES : saved[feature],
      disabled: page.saving,
    };
  };
  const credits = (): PlanItem | null => {
    if (!hasCredits(lines) || data?.credits.unavailable === "unlimited") return null;
    const offer = lines.open ? lines.credits.offer : null;
    const size = offer?.credits ?? (lines.credits.now.blocks ? lines.credits.now.credits / lines.credits.now.blocks : 0);
    if (!size) return null;
    return {
      id: "add-aiCredits",
      label: t("billing.lines.kind.aiCredits"),
      price: offer ? `${extra.eachCredits(offer.monthlyPrice, size)}. ${t("billing.customize.creditsWhen", { date: endsAt })}` : t("billing.credits.next.fixed.not_sold"),
      note: lines.credits.now.credits > 0 ? t("billing.customize.creditsNow", { credits: n(lines.credits.now.credits) }) : null,
      chosen: extra.credits((pick.aiCredits - saved.aiCredits) * size),
      value: pick.aiCredits * size,
      onChange: (value) => page.change({ aiCredits: value / size }),
      // Not on sale now: fewer can be kept, more cannot be added.
      max: (offer ? lines.credits.max : saved.aiCredits) * size,
      step: size,
      disabled: page.saving,
    };
  };
  const items = [places("workspaces"), sites ? places("websites") : null, credits()].filter((item) => item !== null);

  const amount = (value: number | undefined) => (value === undefined ? "…" : money(value, data?.currency ?? "EGP"));
  const today = data?.today.total ?? 0;
  const next = data?.next;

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
                lines: (data?.today.lines ?? []).map((line) => ({
                  id: line.feature,
                  label: t("billing.customize.daysLeft", { what: extra.places(line.feature, line.count) ?? "", days: n(data?.today.days ?? 0) }),
                  amount: amount(line.amount),
                })),
                total: { label: t("billing.customize.total"), amount: amount(data?.today.total) },
                empty: data && today === 0 ? t("billing.customize.nothingToday") : undefined,
              },
              {
                id: "next",
                title: t("billing.nextPayment.by", { date: next ? date(next.renewsAt) : endsAt }),
                lines: next ? [{ id: "plan", label: t("billing.customize.planLine", { package: text(data!.name), period: t(`billing.period.${next.period}`) }), amount: amount(next.planAmount) }, ...billRows(next.lines, next.currency)] : [],
                total: { label: t("billing.customize.total"), amount: amount(next?.total) },
              },
            ]}
          />
          <Deal deal={settled ? data?.betterDeal : null} currency={data?.currency ?? "EGP"} period={pick.period} onTake={(deal) => page.takeDeal(deal.packageId)} />
          {simulated && changes.buying && (
            <Alert variant="warning">
              <AlertDescription>{t("billing.confirm.test")}</AlertDescription>
            </Alert>
          )}
        </>
      }
      total={{
        label: t("billing.customize.toPay"),
        amount: amount(data?.today.total),
        note: next ? t("billing.customize.then", { total: amount(next.total), date: date(next.renewsAt) }) : null,
        busy: !settled,
      }}
      action={
        <div className="space-y-3">
          {page.error != null && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>
                {page.partly && `${t("billing.customize.partly")} `}
                {t(errorKeyOf(page.error))}
              </AlertDescription>
            </Alert>
          )}
          <Button
            className="w-full"
            loading={page.saving}
            // Pays and saves only what the API has just answered for.
            disabled={!settled || !changes.any}
            onClick={page.save}
          >
            {changes.buying ? t("billing.confirm.pay", { price: amount(data?.today.total) }) : t("billing.customize.save")}
          </Button>
          {changes.any && (
            <Button variant="ghost" size="sm" className="w-full" disabled={page.saving} onClick={() => page.change(discard)}>
              {t("billing.customize.discard")}
            </Button>
          )}
        </div>
      }
    >
      {pkg ? (
        <div className="space-y-2">
          <PlanHead accountId={accountId} pkg={pkg} period={pick.period} onPeriod={(period) => page.change({ period })} disabled={page.saving} />
          <p className="text-[13px] text-muted-foreground">
            {t(pick.packageId !== subscription.package.id || pick.period !== subscription.period ? "billing.customize.termsFrom" : "billing.customize.termsWhen", { package: text(pkg.name), date: endsAt })}
          </p>
        </div>
      ) : (
        <Alert variant="warning">
          <AlertDescription>{t("billing.customize.packageGone")}</AlertDescription>
        </Alert>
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
      {items.length > 0 && <PlanItems items={items} less={t("billing.stepper.less")} more={t("billing.stepper.more")} />}
      {next && <RenewalList accountId={accountId} lines={lines} next={next} sites={sites} />}
    </PlanCustomizer>
  );
}
