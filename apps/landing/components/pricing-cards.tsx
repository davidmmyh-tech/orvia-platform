"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@orvistra/ui/ui/button";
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
import type { LandingCopy } from "@/copy/types";
import { chosenPlanParams } from "@/lib/chosen-plan";
import { PricingTicket, TicketLine } from "./pricing-ticket";
import { Switcher } from "./switcher";
import { TeamRing } from "./team-ring";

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
  /** The plan page; the button adds the package and the period on show. */
  href: string;
  highlighted: boolean;
  prices: Price[];
};

/** The free account's card: 0 EGP, what it includes, and that going live needs a plan. */
export type FreeCard = { name: string; description: string; priceSuffix: string; features: string[]; goLive: string; cta: string; href: string };

type Labels = {
  badge: string;
  view: LandingCopy["pricingView"];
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

/** Columns for the number of packages shown: one is a wide ticket like the free start; up to four sit in one row; more wrap in rows of three. */
const gridFor = (count: number): string => (count === 1 ? "" : count === 2 ? "md:grid-cols-2" : count === 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-2 lg:grid-cols-3");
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
      {/* The free start is a ticket of its own, so the row below is the packages', however many there are. */}
      <PricingTicket
        tone="free"
        wide
        name={free.name}
        description={free.description}
        price={{ amount: formatMoney(0, CURRENCY, locale), suffix: free.priceSuffix }}
        action={
          <Button asChild variant="dark" className="h-11 w-full bg-on-yellow font-semibold text-white">
            <Link href={free.href}>{free.cta}</Link>
          </Button>
        }
      >
        <ul className="flex flex-col gap-2.5">
          {free.features.map((feature, i) => (
            <TicketLine key={i}>{feature}</TicketLine>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">{free.goLive}</p>
      </PricingTicket>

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
          const wide = shown.length === 1;
          return (
            <PricingTicket
              key={card.key}
              tone={card.highlighted ? "star" : "plain"}
              wide={wide}
              name={card.name}
              description={card.description}
              sticker={card.highlighted ? labels.badge : null}
              art={<TeamRing className={`mx-auto w-[210px] shrink-0 ${wide ? "lg:mx-3 lg:w-[250px]" : ""}`} />}
              price={
                price
                  ? {
                      amount: formatMoney(price.amount, price.currency, locale),
                      suffix: labels.periods[price.period].suffix,
                      saving: discount
                        ? labels.saving
                            .replace("{percent}", formatNumber(discount.percent, locale))
                            .replace("{amount}", formatMoney(discount.saving, price.currency, locale))
                        : null,
                    }
                  : null
              }
              action={
                closed ? (
                  <Button disabled variant="outline" className="h-11 w-full font-semibold">
                    {closed.cta}
                  </Button>
                ) : (
                  // A package published before it had a card has no button text yet.
                  card.cta && (
                    <Button asChild variant={card.highlighted ? "highlight" : "default"} className="h-11 w-full font-semibold">
                      <Link href={price ? `${card.href}?${chosenPlanParams({ packageKey: card.key, period: price.period, workspaces: 0, websites: 0, creditBlocks: 0 })}` : card.href}>{card.cta}</Link>
                    </Button>
                  )
                )
              }
            >
              <Features items={card.features} more={labels.view.more} less={labels.view.less} locale={locale} />
            </PricingTicket>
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

/** What a package includes: its first lines, and the rest opened in place, so cards stay close in height whatever each lists. */
function Features({ items, more, less, locale }: { items: string[]; more: string; less: string; locale: Locale }) {
  const [open, setOpen] = useState(false);
  // One line over the limit is shown rather than hidden behind a button.
  const long = items.length > FEATURES_SHOWN + 1;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2.5">
        {(long && !open ? items.slice(0, FEATURES_SHOWN) : items).map((feature, i) => (
          <TicketLine key={i}>{feature}</TicketLine>
        ))}
      </ul>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="self-start text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
          {open ? less : more.replace("{count}", formatNumber(items.length, locale))}
        </button>
      )}
    </div>
  );
}

