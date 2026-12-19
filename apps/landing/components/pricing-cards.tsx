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
  formatMoney,
  formatNumber,
  periodDiscount,
  type Price,
  type PriceRegion,
  priceRegions,
} from "@orvistra/content/billing";
import type { Locale } from "@orvistra/content";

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

/** The free trial's card: no price, its length in the headline. */
export type TrialCard = { name: string; description: string; headline: string; features: string[]; cta: string; href: string };

type Labels = {
  badge: string;
  regionSwitch: string;
  periodSwitch: string;
  regions: Record<PriceRegion, string>;
  periods: Record<BillingPeriod, { label: string; suffix: string }>;
  /** `{percent}` and `{amount}` are replaced. */
  saving: string;
  vatNotes: Record<PriceRegion, string | null>;
};

type Props = { locale: Locale; initialRegion: PriceRegion; cards: PricingCard[]; trial: TrialCard | null; labels: Labels };

/** Columns for the number of cards, so four sit in one row on wide screens. */
const GRID: Record<number, string> = { 1: "md:grid-cols-1 max-w-md", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-2 xl:grid-cols-4" };

/** The periods any card sells in the region, shortest first. */
function periodsIn(cards: PricingCard[], region: PriceRegion): BillingPeriod[] {
  return billingPeriods.filter((period) => cards.some((card) => card.prices.some((p) => p.region === region && p.period === period)));
}

/**
 * The cards and their two switches, region and billing period. Both regions' prices are in
 * the page, so switching needs no request. A card without the chosen period shows its shortest one.
 */
export function PricingCards({ locale, initialRegion, cards, trial, labels }: Props) {
  const [region, setRegion] = useState<PriceRegion>(initialRegion);
  const [chosen, setChosen] = useState<BillingPeriod | null>(null);
  const offered = periodsIn(cards, region);
  const period = chosen && offered.includes(chosen) ? chosen : (offered[0] ?? "month_1");
  const vatNote = labels.vatNotes[region];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-4">
        <Switcher
          label={labels.regionSwitch}
          options={priceRegions.map((value) => ({ value, label: labels.regions[value] }))}
          value={region}
          onChange={setRegion}
        />
        {offered.length > 1 && (
          <Switcher
            label={labels.periodSwitch}
            options={offered.map((value) => ({ value, label: labels.periods[value].label }))}
            value={period}
            onChange={setChosen}
          />
        )}
      </div>

      <div className={`grid gap-6 ${GRID[cards.length + (trial ? 1 : 0)] ?? "md:grid-cols-3"}`}>
        {trial && (
          <Card className="flex flex-col rounded-[20px] border-border shadow-none">
            <CardHeader className="gap-3">
              <CardTitle className="font-display text-xl">{trial.name}</CardTitle>
              <CardDescription>{trial.description}</CardDescription>
              <p className="font-display text-4xl font-bold">{trial.headline}</p>
            </CardHeader>
            <CardContent className="flex-1">
              <Features items={trial.features} />
            </CardContent>
            <CardFooter>
              <Button asChild variant="outline" className="h-11 w-full rounded-[10px] font-semibold">
                <Link href={trial.href}>{trial.cta}</Link>
              </Button>
            </CardFooter>
          </Card>
        )}
        {cards.map((card) => {
          const inRegion = card.prices.filter((p) => p.region === region);
          const price = inRegion.find((p) => p.period === period) ?? [...inRegion].sort((a, b) => billingPeriods.indexOf(a.period) - billingPeriods.indexOf(b.period))[0];
          const discount = price ? periodDiscount(card.prices, region, price.period) : null;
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
              {card.cta && (
                <CardFooter>
                  <Button
                    asChild
                    variant={card.highlighted ? "default" : "outline"}
                    className={`h-11 w-full rounded-[10px] font-semibold ${card.highlighted ? "bg-brand text-white hover:bg-brand/90" : ""}`}
                  >
                    <Link href={card.href}>{card.cta}</Link>
                  </Button>
                </CardFooter>
              )}
            </Card>
          );
        })}
      </div>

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
