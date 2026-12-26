"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { localizeHref, t, type Locale, type PackageQuote, type PricingText, type PublicPackage } from "@orvistra/content";
import { type BillingPeriod, billingPeriods, countForm, CURRENCY, formatMoney, formatNumber, packageFacts } from "@orvistra/content/billing";
import { PlanCustomizer, PlanDeal, type PlanItem, PlanItems, PlanPayments } from "@orvistra/ui/app/plan-customizer";
import { Button } from "@orvistra/ui/ui/button";
import type { LandingCopy } from "@/copy/types";
import { Switcher } from "@/components/switcher";
import { type ChosenPlan, chosenPlanParams, withChosenPlan } from "@/lib/chosen-plan";
import { factLine, storageSize } from "@/lib/package-facts";
import { usePackageQuote } from "@/lib/use-package-quote";

type Copy = LandingCopy["planPage"];
type Props = {
  locale: Locale;
  pkg: PublicPackage;
  /** Every package on sale: the better deal is one of them. */
  packages: PublicPackage[];
  first: ChosenPlan;
  pricing: PricingText;
  vatNote: string | null;
  copy: Copy;
  signUp: string;
  /** Null when the dashboard has no address. */
  signIn: string | null;
};

/** The extras as far as the package offers them: an address can ask for what it does not. */
const offeredOf = (chosen: ChosenPlan, { extras }: PublicPackage): ChosenPlan => ({
  ...chosen,
  workspaces: Math.min(chosen.workspaces, extras.workspaces?.max ?? 0),
  websites: Math.min(chosen.websites, extras.websites?.max ?? 0),
  creditBlocks: Math.min(chosen.creditBlocks, extras.aiCredits?.max ?? 0),
});

/**
 * Putting a plan together before having an account, drawn by the same component as the dashboard's
 * page. The address follows the choice, so it can be kept, sent, or gone back to; the buttons take
 * it to signing up or in.
 */
export function PlanCustomize({ locale, pkg: firstPkg, packages, first, pricing, vatNote, copy, signUp, signIn }: Props) {
  const [chosen, setChosen] = useState(() => offeredOf(first, firstPkg));
  const pkg = packages.find((each) => each.key === chosen.packageKey) ?? firstPkg;
  const { quote, loading, failed, retry } = usePackageQuote(chosen);
  const query = chosenPlanParams(chosen).toString();
  useEffect(() => {
    window.history.replaceState(window.history.state, "", `?${query}`);
  }, [query]);

  const money = (amount: number) => formatMoney(amount, CURRENCY, locale);
  const n = (value: number) => formatNumber(value, locale);
  const amount = (value: number | undefined) => (value === undefined ? "…" : money(value));
  const price = pkg.prices.find((each) => each.period === chosen.period);
  const periods = billingPeriods.filter((each) => pkg.prices.some((cell) => cell.period === each));
  const periodLabel = (period: BillingPeriod) => t(pricing.periods[period].label, locale);
  const { workspaces, websites, aiCredits } = pkg.extras;
  const added = {
    workspaces: chosen.workspaces > 0 ? copy.added.workspaces[countForm(locale, chosen.workspaces)].replace("{count}", n(chosen.workspaces)) : null,
    websites: chosen.websites > 0 ? copy.added.websites[countForm(locale, chosen.websites)].replace("{count}", n(chosen.websites)) : null,
    credits: chosen.creditBlocks > 0 && aiCredits ? copy.added.credits.replace("{credits}", n(chosen.creditBlocks * aiCredits.credits)) : null,
  };
  /** What the plan has of it already; nothing said for none. */
  const included = (count: number) => (count > 0 ? copy.included.replace("{count}", n(count)) : null);

  const items: PlanItem[] = [
    ...(workspaces
      ? [
          {
            id: "add-workspaces",
            label: copy.items.workspaces,
            price: copy.each.replace("{price}", money(workspaces.monthlyPrice)),
            note: pkg.limits.workspaces.unlimited ? null : included(pkg.limits.workspaces.max ?? 0),
            chosen: added.workspaces,
            value: chosen.workspaces,
            max: workspaces.max,
            onChange: (value: number) => setChosen((now) => ({ ...now, workspaces: value })),
          },
        ]
      : []),
    ...(websites
      ? [
          {
            id: "add-websites",
            label: copy.items.websites,
            price: copy.each.replace("{price}", money(websites.monthlyPrice)),
            note: included(pkg.websitesCovered),
            chosen: added.websites,
            value: chosen.websites,
            max: websites.max,
            onChange: (value: number) => setChosen((now) => ({ ...now, websites: value })),
          },
        ]
      : []),
    ...(aiCredits
      ? [
          {
            id: "add-credits",
            label: copy.items.credits,
            price: copy.eachCredits.replace("{price}", money(aiCredits.monthlyPrice)).replace("{credits}", n(aiCredits.credits)),
            note: pkg.limits.aiCredits.unlimited ? null : included(pkg.limits.aiCredits.max ?? 0),
            chosen: added.credits,
            value: chosen.creditBlocks * aiCredits.credits,
            step: aiCredits.credits,
            max: aiCredits.max * aiCredits.credits,
            onChange: (value: number) => setChosen((now) => ({ ...now, creditBlocks: value / aiCredits.credits })),
          },
        ]
      : []),
  ];

  const lines = [
    { id: "plan", label: copy.planLine.replace("{package}", t(pkg.name, locale)).replace("{period}", periodLabel(chosen.period)), amount: amount(quote?.planAmount) },
    ...(added.workspaces ? [{ id: "workspaces", label: added.workspaces, amount: amount(quote?.workspaces.amount) }] : []),
    ...(added.websites ? [{ id: "websites", label: added.websites, amount: amount(quote?.websites.amount) }] : []),
    ...(added.credits ? [{ id: "credits", label: added.credits, amount: amount(quote?.aiCredits.amount) }] : []),
  ];
  // Only a package that can be shown and taken here; the API found it and worked out both numbers.
  const deal = !loading && quote?.betterDeal && packages.some((each) => each.key === quote.betterDeal!.packageKey) ? quote.betterDeal : null;

  return (
    <PlanCustomizer
      summaryTitle={copy.summary}
      summary={
        <>
          <PlanPayments busy={loading} payments={[{ id: "first", title: copy.firstPayment, lines }]} />
          <p className="text-[13px] text-muted-foreground">
            {copy.noRenewal} {vatNote}
          </p>
          {deal && (
            <PlanDeal
              title={copy.deal.title.replace("{package}", t(deal.name, locale)).replace("{saving}", money(deal.saving))}
              gains={[{ id: "price", text: copy.deal.price.replace("{price}", money(deal.amount)).replace("{period}", periodLabel(chosen.period)) }, ...deal.more.map((more) => ({ id: more.feature, text: gainText(more, copy, pricing, locale) }))]}
              action={
                <Button variant="outline" size="sm" onClick={() => setChosen({ packageKey: deal.packageKey, period: chosen.period, workspaces: 0, websites: 0, creditBlocks: 0 })}>
                  {copy.deal.take.replace("{package}", t(deal.name, locale))}
                </Button>
              }
            />
          )}
        </>
      }
      total={{ label: copy.toPay, amount: amount(quote?.total), note: failed ? null : copy.payLater, busy: loading }}
      action={
        failed ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm">
            {failed === "refused" ? copy.refused : copy.failed}
            {failed === "refused" ? (
              <Button asChild variant="outline" size="sm">
                <Link href={localizeHref("#pricing", locale)}>{copy.seePlans}</Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={retry}>
                {copy.retry}
              </Button>
            )}
          </div>
        ) : (
          <div className="flex gap-2 lg:flex-col">
            <Button asChild className="h-11 flex-1 rounded-[10px] font-semibold lg:flex-none">
              <a href={withChosenPlan(signUp, chosen)}>{copy.signUp}</a>
            </Button>
            {signIn && (
              <Button asChild variant="ghost" className="h-11 rounded-[10px]">
                <a href={withChosenPlan(signIn, chosen)}>{copy.signIn}</a>
              </Button>
            )}
          </div>
        )
      }
    >
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold">{t(pkg.name, locale)}</h2>
            {price && (
              <p className="text-muted-foreground">
                {money(price.amount)} {t(pricing.periods[price.period].suffix, locale)}
              </p>
            )}
          </div>
          <Link href={localizeHref("#pricing", locale)} className="text-sm font-semibold text-brand-text underline-offset-4 hover:underline">
            {copy.another}
          </Link>
        </div>
        {periods.length > 1 && (
          <Switcher
            label={t(pricing.switchLabels.period, locale)}
            options={periods.map((value) => ({ value, label: periodLabel(value) }))}
            value={chosen.period}
            onChange={(period) => setChosen((now) => ({ ...now, period }))}
          />
        )}
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">{copy.whatsIncluded}</summary>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-muted-foreground">
            {packageFacts(pkg).map((fact) => (
              <li key={fact.kind}>{factLine(fact, pricing, locale)}</li>
            ))}
          </ul>
        </details>
      </div>
      {items.length > 0 && <PlanItems items={items} less={copy.oneLess} more={copy.oneMore} />}
    </PlanCustomizer>
  );
}

/** What the better deal has more of: "People: 5 instead of 3", or the thing itself when this plan has none of it. */
function gainText({ feature, has, gives }: NonNullable<PackageQuote["betterDeal"]>["more"][number], copy: Copy, pricing: PricingText, locale: Locale): string {
  if (feature === "marketing" || feature === "ownDomain") return t(pricing.includes[feature], locale);
  const say = (value: number | null) => (value === null ? copy.deal.unlimited : feature === "storageMb" ? storageSize(value, locale) : formatNumber(value, locale));
  return copy.deal.gain.replace("{name}", copy.deal.features[feature]).replace("{gives}", say(gives)).replace("{has}", say(has));
}
