"use client";

import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import { ExternalLink } from "lucide-react";
import Image from "next/image";
import type { LandingCopy } from "@/copy";
import type { TemplateCard } from "@/lib/templates";

type Props = { cards: TemplateCard[]; text: LandingCopy["store"]["templates"] };

/**
 * The store's templates, one at a time (docs/features/sites/demo.md): each shown in a browser's
 * frame by its own sample store, with who it is made for and the way to open it live. A client
 * part only for the tabs; everything in it is worked out on the server (`templateCards`).
 */
export function TemplateShowcase({ cards, text }: Props) {
  return (
    <Tabs id="templates" defaultValue={cards[0]?.key} className="scroll-mt-28 gap-8">
      <TabsList aria-label={text.title}>
        {cards.map((card) => (
          <TabsTrigger key={card.key} value={card.key} className="text-base">
            {card.name}
          </TabsTrigger>
        ))}
      </TabsList>
      {cards.map((card) => (
        <TabsContent key={card.key} value={card.key} className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-14">
          <BrowserFrame card={card} alt={text.thumbnail.replace("{name}", card.name)} free={text.free} />
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <h3 className="font-display text-3xl font-semibold">{card.name}</h3>
              <p className="text-lg leading-relaxed text-muted-foreground">{card.summary}</p>
            </div>
            <div className="flex flex-col gap-3">
              <span className="text-sm font-medium">{text.bestFor}</span>
              <ul className="flex flex-wrap gap-2">
                {card.productTypes.map((type) => (
                  <li key={type} className="rounded-full border border-border bg-card px-3.5 py-1.5 text-[13px] font-semibold">
                    {type}
                  </li>
                ))}
              </ul>
            </div>
            {card.demo && (
              <div className="flex flex-col gap-3 border-t border-border pt-6">
                <Button asChild size="lg" className="self-start">
                  <a href={card.demo} target="_blank" rel="noopener">
                    {text.live}
                    <ExternalLink aria-hidden />
                    <span className="sr-only">({text.newTab})</span>
                  </a>
                </Button>
                <p className="text-[13px] text-muted-foreground">{text.note}</p>
              </div>
            )}
          </div>
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** The sample store's thumbnail in a browser's frame, its address in the bar. The address is a web address: left to right in either language. */
/** `free`: every template costs nothing; building a store is free on any plan and with none (billing/free-account.md), only publishing is paid. */
function BrowserFrame({ card, alt, free }: { card: TemplateCard; alt: string; free: string }) {
  const address = card.demo?.replace(/^https?:\/\//, "") ?? null;
  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-5 py-3.5">
        <span className="size-2.5 rounded-full bg-skeleton" aria-hidden />
        <span className="size-2.5 rounded-full bg-skeleton" aria-hidden />
        <span className="size-2.5 rounded-full bg-skeleton" aria-hidden />
        <span dir="ltr" className="ms-3 flex h-7 min-w-0 flex-1 items-center truncate rounded-lg bg-subtle px-3 text-[13px] text-muted-foreground">
          {address}
        </span>
        <Badge variant="chip" className="shrink-0">
          {free}
        </Badge>
      </div>
      <Image src={card.thumbnail} alt={alt} placeholder="blur" sizes="(min-width: 1024px) 680px, 100vw" className="aspect-[8/5] w-full object-cover object-top" />
    </div>
  );
}
