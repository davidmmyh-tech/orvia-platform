import Link from "next/link";
import { Check } from "lucide-react";
import { localizeHref } from "@orvistra/content";
import { Button } from "@orvistra/ui/ui/button";
import type { SectionProps } from "./shared";
import { Stage } from "./stage";

/** The idea of the whole page, and the product showing it: one message, and the team plays. */
export function Hero({ copy, locale }: SectionProps) {
  const { hero } = copy;
  return (
    <section className="mx-auto flex max-w-[1200px] flex-col gap-10 px-6 pb-24 pt-12 md:pt-14">
      <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[7fr_5fr]">
        <h1 className="font-display text-5xl font-bold leading-[1.04] text-balance md:text-[68px]">{hero.headline}</h1>
        <div className="flex flex-col gap-5">
          <p className="text-lg leading-relaxed text-muted-foreground">{hero.subheadline}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild size="lg" className="rounded-xl px-6 text-base font-semibold">
              <Link href={localizeHref(hero.primaryCta.href, locale)}>{hero.primaryCta.label}</Link>
            </Button>
            <span className="flex items-center gap-2 text-[15px] text-muted-foreground">
              <Check className="size-4 text-brand-text" aria-hidden />
              {hero.free}
            </span>
          </div>
        </div>
      </div>
      <Stage copy={copy} />
    </section>
  );
}
