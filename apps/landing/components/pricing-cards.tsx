"use client";

import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import {
  type BillingPeriod,
  billingPeriods,
  CURRENCY,
  formatMoney,
  formatNumber,
  periodDiscount,
  type Price,
} from "@orvistra/content/billing";
import type { Locale } from "@orvistra/content";
import { withChosenPlan } from "@/lib/chosen-plan";

export type PricingCard = {
  key: string;
  name: string;
  description: string;
  features: string[];
  cta: string;
  href: string;
  highlighted: boolean;
  prices: Price[];
};

/** The free account's card: 0 EGP, what it includes, and that going live needs a plan. */
export type FreeCard = { name: string; description: string; priceSuffix: string; features: string[]; goLive: string; cta: string; href: string };

type Labels = {
  badge: string;
  periodSwitch: string;
  periods: Record<BillingPeriod, { label: string; suffix: string }>;
  /** `{percent}` and `{amount}` are replaced. */
  saving: string;
  /** What prices include, if staff wrote it. */
  vatNote: string | null;
};

/** While no plan can be bought (payments off or new subscriptions paused): the packages' buttons are off and say so. */
export type PlansClosed = { cta: string; note: string; demo: string; call: string; contactHref: string; phone: { shown: string; dialled: string } };

type Props = { locale: Locale; cards: PricingCard[]; free: FreeCard; labels: Labels; closed: PlansClosed | null };

/** Columns for the number of cards, so four sit in one row on wide screens. */
const GRID: Record<number, string> = { 1: "md:grid-cols-1 max-w-md", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-2 xl:grid-cols-4" };

/** The periods any card sells, shortest first. */
function periodsIn(cards: PricingCard[]): BillingPeriod[] {
  return billingPeriods.filter((period) => cards.some((card) => card.prices.some((p) => p.period === period)));
}

/**
 * The cards and the billing period switch, in EGP. Every period's price is in
 * the page, so switching needs no request. A card without the chosen period shows its shortest one.
 */
export function PricingCards({ locale, cards, free, labels, closed }: Props) {
  const [chosen, setChosen] = useState<BillingPeriod | null>(null);
  const offered = periodsIn(cards);
  const period = chosen && offered.includes(chosen) ? chosen : (offered[0] ?? "month_1");
  const vatNote = labels.vatNote;

  return (
    <div className="flex flex-col gap-8">
      {offered.length > 1 && (
        <Switcher
          label={labels.periodSwitch}
          options={offered.map((value) => ({ value, label: labels.periods[value].label }))}
          value={period}
          onChange={setChosen}
        />
      )}

      <div className={`grid gap-6 ${GRID[cards.length + 1] ?? "md:grid-cols-3"}`}>
        <Card className="flex flex-col rounded-[20px] border-border shadow-none">
          <CardHeader className="gap-3">
            <CardTitle className="font-display text-xl">{free.name}</CardTitle>
            <CardDescription>{free.description}</CardDescription>
            <p className="flex items-baseline gap-1.5">
              <span className="font-display text-4xl font-bold">{formatMoney(0, CURRENCY, locale)}</span>
              <span className="text-sm text-muted-foreground">{free.priceSuffix}</span>
            </p>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-5">
            <Features items={free.features} />
            <p className="border-t border-border pt-4 text-sm text-muted-foreground">{free.goLive}</p>
          </CardContent>
          <CardFooter>
            <Button asChild variant="outline" className="h-11 w-full rounded-[10px] font-semibold">
              <Link href={free.href}>{free.cta}</Link>
            </Button>
          </CardFooter>
        </Card>
        {cards.map((card) => {
          const price = card.prices.find((p) => p.period === period) ?? [...card.prices].sort((a, b) => billingPeriods.indexOf(a.period) - billingPeriods.indexOf(b.period))[0];
          const discount = price ? periodDiscount(card.prices, price.period) : null;
          return (
            <Card
              key={card.key}
              className={`flex flex-col rounded-[20px] shadow-none ${card.highlighted ? "border-2 border-brand" : "border-border"}`}
            >
              <CardHeader className="gap-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="font-display text-xl">{card.name}</CardTitle>
                  {card.highlighted && <Badge variant="chip">{labels.badge}</Badge>}
                </div>
                <CardDescription>{card.description}</CardDescription>
                {price && (
                  <div className="flex flex-col gap-2">
                    <p className="flex items-baseline gap-1.5">
                      <span className="font-display text-4xl font-bold">{formatMoney(price.amount, price.currency, locale)}</span>
                      <span className="text-sm text-muted-foreground">{labels.periods[price.period].suffix}</span>
                    </p>
                    {discount && (
                      <Badge variant="ok" className="self-start">
                        {labels.saving
                          .replace("{percent}", formatNumber(discount.percent, locale))
                          .replace("{amount}", formatMoney(discount.saving, price.currency, locale))}
                      </Badge>
                    )}
                  </div>
                )}
              </CardHeader>
              <CardContent className="flex-1">
                <Features items={card.features} />
              </CardContent>
              {/* A package published before it had a card has no button text yet. */}
              {closed ? (
                <CardFooter>
                  <Button disabled variant="outline" className="h-11 w-full rounded-[10px] font-semibold">
                    {closed.cta}
                  </Button>
                </CardFooter>
              ) : card.cta && (
                <CardFooter>
                  <Button
                    asChild
                    variant={card.highlighted ? "default" : "outline"}
                    className={`h-11 w-full rounded-[10px] font-semibold ${card.highlighted ? "bg-brand text-white hover:bg-brand/90" : ""}`}
                  >
                    <Link href={price ? withChosenPlan(card.href, card.key, price.period) : card.href}>{card.cta}</Link>
                  </Button>
                </CardFooter>
              )}
            </Card>
          );
        })}
      </div>

      {closed && (
        <div className="flex flex-col gap-4 rounded-[20px] border border-border p-6 md:flex-row md:items-center md:justify-between">
          <p className="font-medium">{closed.note}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild className="h-11 rounded-[10px] bg-brand px-5 font-semibold text-white hover:bg-brand/90">
              <Link href={closed.contactHref}>{closed.demo}</Link>
            </Button>
            <p className="text-sm text-muted-foreground">
              {closed.call}{" "}
              <a href={`tel:${closed.phone.dialled}`} dir="ltr" className="font-semibold text-foreground underline-offset-4 hover:underline">
                {closed.phone.shown}
              </a>
            </p>
          </div>
        </div>
      )}
      {vatNote && <p className="text-sm text-muted-foreground">{vatNote}</p>}
    </div>
  );
}

function Features({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((feature, i) => (
        <li key={i} className="flex items-start gap-2 text-[15px]">
          <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
          {feature}
        </li>
      ))}
    </ul>
  );
}

/** A small segmented control: one choice of a few, each a pressed or unpressed button. */
function Switcher<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-full border border-border p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
            option.value === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
