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

/** What a package is, as the API answers it. */
type Kind = "marketing" | "website" | "bundle" | "none";
const KINDS = ["marketing", "website", "bundle"] as const satisfies readonly Kind[];

export type PricingCard = {
  key: string;
  kind: Kind;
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
  view: { kinds: { label: string; all: string } & Record<(typeof KINDS)[number], string>; more: string; less: string };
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

/** Columns for the number of packages shown: up to four sit in one row; more wrap in rows of three. */
const gridFor = (count: number): string => (count === 1 ? "max-w-md" : count === 2 ? "md:grid-cols-2" : count === 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-2 lg:grid-cols-3");
/** From this many packages, of more than one kind, the visitor can narrow them to a kind. */
const FILTER_FROM = 4;
/** A card shows this many lines of what it includes; the rest open in place. */
const FEATURES_SHOWN = 6;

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
  const [kind, setKind] = useState<"all" | (typeof KINDS)[number]>("all");
  const kinds = KINDS.filter((value) => cards.some((card) => card.kind === value));
  const filtered = cards.length >= FILTER_FROM && kinds.length > 1;
  const shown = filtered && kind !== "all" ? cards.filter((card) => card.kind === kind) : cards;
  const offered = periodsIn(cards);
  const period = chosen && offered.includes(chosen) ? chosen : (offered[0] ?? "month_1");
  const vatNote = labels.vatNote;

  return (
    <div className="flex flex-col gap-8">
      {/* The free start is a band of its own, so the row below is the packages', however many there are. */}
      <div className="flex flex-col gap-6 rounded-[20px] border border-border p-6 md:p-8 lg:flex-row lg:items-center lg:gap-10">
        <div className="flex flex-col gap-3 lg:w-[300px] lg:shrink-0">
          <h3 className="font-display text-xl font-semibold">{free.name}</h3>
          <p className="text-sm text-muted-foreground">{free.description}</p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-display text-4xl font-bold">{formatMoney(0, CURRENCY, locale)}</span>
            <span className="text-sm text-muted-foreground">{free.priceSuffix}</span>
          </p>
        </div>
        <div className="flex flex-1 flex-col gap-4">
          <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {free.features.map((feature, i) => (
              <Feature key={i}>{feature}</Feature>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{free.goLive}</p>
        </div>
        <Button asChild variant="outline" className="h-11 rounded-[10px] px-6 font-semibold lg:shrink-0">
          <Link href={free.href}>{free.cta}</Link>
        </Button>
      </div>

      {(offered.length > 1 || filtered) && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          {filtered && (
            <Switcher
              label={labels.view.kinds.label}
              options={[{ value: "all" as const, label: labels.view.kinds.all }, ...kinds.map((value) => ({ value, label: labels.view.kinds[value] }))]}
              value={kind}
              onChange={setKind}
            />
          )}
          {offered.length > 1 && (
            <Switcher
              label={labels.periodSwitch}
              options={offered.map((value) => ({ value, label: labels.periods[value].label }))}
              value={period}
              onChange={setChosen}
            />
          )}
        </div>
      )}

      <div className={`grid gap-6 ${gridFor(shown.length)}`}>
        {shown.map((card) => {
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
                <Features items={card.features} more={labels.view.more} less={labels.view.less} locale={locale} />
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

function Feature({ children }: { children: string }) {
  return (
    <li className="flex items-start gap-2 text-[15px]">
      <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
      {children}
    </li>
  );
}

/** What a package includes: its first lines, and the rest opened in place, so cards stay close in height whatever each lists. */
function Features({ items, more, less, locale }: { items: string[]; more: string; less: string; locale: Locale }) {
  const [open, setOpen] = useState(false);
  // One line over the limit is shown rather than hidden behind a button.
  const long = items.length > FEATURES_SHOWN + 1;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2.5">
        {(long && !open ? items.slice(0, FEATURES_SHOWN) : items).map((feature, i) => (
          <Feature key={i}>{feature}</Feature>
        ))}
      </ul>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="self-start text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {open ? less : more.replace("{count}", formatNumber(items.length, locale))}
        </button>
      )}
    </div>
  );
}

/** A small segmented control: one choice of a few, each a pressed or unpressed button. */
function Switcher<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-3xl border border-border p-1">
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
