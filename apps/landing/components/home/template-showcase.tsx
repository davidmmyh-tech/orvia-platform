"use client";

import { type CSSProperties, type PointerEvent, useState } from "react";
import type { Locale } from "@orvistra/content";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import Image from "next/image";
import type { LandingCopy } from "@/copy";
import type { TemplateCard } from "@/lib/templates";
import { useDeck } from "@/lib/use-deck";
import styles from "./template-deck.module.css";
import { TemplateDialog } from "./template-dialog";

type Props = { cards: TemplateCard[]; text: LandingCopy["store"]["templates"]; locale: Locale };

/** How each card lies, by its place from the top, in degrees. */
const LEAN = [-1, 3, -4, 5, -6];

/** What the templates are made for, each thing once, with every template (by its place in `cards`) made for it. */
function kindsOf(cards: TemplateCard[]) {
  const kinds = new Map<string, number[]>();
  cards.forEach((card, at) => card.productTypes.forEach((type) => kinds.set(type, [...(kinds.get(type) ?? []), at])));
  return [...kinds].map(([name, madeFor]) => ({ name, madeFor }));
}

/**
 * The store's templates as a deck to play with (docs/features/sites/demo.md): flick the card on
 * top away, or say what you sell and the template made for it is dealt. Opening one shows its
 * sample store in a dialog, so the visitor stays on the page; a new tab is the second choice.
 */
export function TemplateShowcase({ cards, text, locale }: Props) {
  const deck = useDeck(cards.length);
  const [open, setOpen] = useState(false);
  const card = cards[deck.top];
  if (!card) return null;

  /** The template made for it; pressed again, the next one made for it too. */
  function deal(madeFor: number[]) {
    const next = madeFor.find((at) => at > deck.top) ?? madeFor[0]!;
    if (next !== deck.top) deck.show(next);
  }

  function lead(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    const share = (value: number) => Math.min(0.86, Math.max(0.14, value)).toFixed(3);
    event.currentTarget.style.setProperty("--px", share((event.clientX - box.left) / box.width));
    event.currentTarget.style.setProperty("--py", share((event.clientY - box.top) / box.height));
  }

  return (
    // A card on its way out may pass the screen's edge: it is cut there, never a page that scrolls sideways.
    <div id="templates" className="-mx-6 grid scroll-mt-28 items-start gap-x-14 gap-y-10 lg:grid-rows-[auto_1fr] overflow-x-clip px-6 py-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      {/* On a phone what is asked comes first, right above the deck it deals from. */}
      <div className="flex flex-col gap-14 max-lg:order-2 lg:row-span-2">
        <div role="group" aria-label={text.title} onPointerMove={lead} className={`${styles.deck} relative aspect-[8/5.7]`}>
          {cards.map((each, at) => {
            const place = (at - deck.top + cards.length) % cards.length;
            const top = place === 0;
            const leaving = top && deck.leaving;
            return (
              <button
                key={each.key}
                type="button"
                aria-label={top && each.demo ? text.open.replace("{name}", each.name) : each.name}
                aria-hidden={!top}
                tabIndex={top ? 0 : -1}
                {...(top ? deck.hand : undefined)}
                onClick={() => {
                  if (!top) deck.show(at);
                  else if (!deck.wasPulled() && each.demo) setOpen(true);
                }}
                style={{ "--place": place, "--lean": LEAN[place % LEAN.length], ...(leaving && { "--side": leaving }) } as CSSProperties}
                className={`${styles.card} ${top ? styles.top : ""} ${leaving ? styles.leaving : ""} select-none rounded-3xl text-start outline-none focus-visible:ring-4 focus-visible:ring-brand`}
              >
                <BrowserFrame card={each} alt={text.thumbnail.replace("{name}", each.name)} free={text.free} />
                {top && each.demo && (
                  <span aria-hidden className={`${styles.open} pointer-events-none rounded-full bg-brand-yellow px-5 py-3 text-[15px] font-semibold text-on-yellow`}>
                    {text.live}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" aria-label={text.previous} onClick={() => deck.show(deck.top - 1, -1)}>
            <ChevronLeft aria-hidden className="rtl:rotate-180" />
          </Button>
          <Button variant="outline" size="icon" aria-label={text.next} onClick={() => deck.show(deck.top + 1)}>
            <ChevronRight aria-hidden className="rtl:rotate-180" />
          </Button>
          <p className="text-[15px] text-muted-foreground">{text.hint}</p>
        </div>
      </div>

      <div className="flex flex-col gap-4 max-lg:order-1">
        <h3 className="font-display text-2xl font-semibold">{text.ask}</h3>
        <div className="flex flex-wrap gap-2">
          {kindsOf(cards).map((kind) => (
            <button
              key={kind.name}
              type="button"
              aria-pressed={kind.madeFor.includes(deck.top)}
              onClick={() => deal(kind.madeFor)}
              className="min-h-9 rounded-full border border-border bg-card px-3.5 py-1.5 text-start text-[13px] font-semibold transition hover:-translate-y-0.5 hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-white motion-reduce:hover:translate-y-0"
            >
              {kind.name}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-5 border-t border-border pt-7 max-lg:order-3">
        {/* Every template's words lie in one place, so the tallest keeps the room and nothing below moves. */}
        <div aria-live="polite" className="grid">
          {cards.map((each) => (
            <div key={each.key} className={`col-start-1 row-start-1 flex flex-col gap-2 ${each === card ? "" : "invisible"}`}>
              <p className="font-display text-3xl font-semibold">{each.name}</p>
              <p className="text-[17px] leading-relaxed text-muted-foreground">{each.summary}</p>
            </div>
          ))}
        </div>
        {card.demo && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button size="lg" onClick={() => setOpen(true)}>
                {text.live}
              </Button>
              <Button asChild variant="ghost" size="lg">
                <a href={card.demo} target="_blank" rel="noopener">
                  {text.newTab}
                  <ExternalLink aria-hidden />
                </a>
              </Button>
            </div>
            <p className="text-[13px] text-muted-foreground">{text.note}</p>
          </>
        )}
      </div>

      <TemplateDialog cards={cards} card={card} open={open} text={text} locale={locale} onOpenChange={setOpen} onChoose={(key) => deck.show(cards.findIndex((each) => each.key === key))} />
    </div>
  );
}

/**
 * The sample store's thumbnail in a browser's frame, its address in the bar (a web address: left
 * to right in either language). `free`: every template costs nothing; building a store is free on
 * any plan and with none (billing/free-account.md), only publishing is paid.
 */
function BrowserFrame({ card, alt, free }: { card: TemplateCard; alt: string; free: string }) {
  const address = card.demo?.replace(/^https?:\/\//, "") ?? null;
  return (
    <span className="flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card">
      <span className="flex items-center gap-2 border-b border-border px-5 py-3">
        <span className="size-2.5 rounded-full bg-skeleton" aria-hidden />
        <span className="size-2.5 rounded-full bg-skeleton" aria-hidden />
        <span className="size-2.5 rounded-full bg-skeleton" aria-hidden />
        <span dir="ltr" className="ms-3 flex h-7 min-w-0 flex-1 items-center truncate rounded-lg bg-subtle px-3 text-[13px] text-muted-foreground">
          {address}
        </span>
        <Badge variant="chip" className="shrink-0">
          {free}
        </Badge>
      </span>
      <Image src={card.thumbnail} alt={alt} draggable={false} placeholder="blur" sizes="(min-width: 1024px) 660px, 100vw" className="min-h-0 w-full flex-1 object-cover object-top" />
    </span>
  );
}
