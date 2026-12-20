import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { localizeHref } from "@orvistra/content";
import { Button } from "@orvistra/ui/ui/button";
import type { SectionProps } from "./shared";

/** The page's end, and where its main buttons lead when the dashboard has no address. */
export function Closing({ copy, locale }: SectionProps) {
  const { closing } = copy;
  return (
    <section id="start" className="mx-auto flex max-w-[1200px] flex-col items-center gap-5 px-6 py-28 text-center">
      <h2 className="max-w-[720px] font-display text-4xl font-bold leading-[1.12] md:text-5xl">{closing.title}</h2>
      <p className="text-lg leading-relaxed text-muted-foreground">{closing.subtitle}</p>
      <Button asChild size="lg" className="mt-2 h-auto rounded-xl bg-brand px-[30px] py-[18px] text-base font-semibold text-white hover:bg-brand/90">
        <Link href={localizeHref(closing.cta.href, locale)}>
          {closing.cta.label}
          <ArrowRight className="rtl:rotate-180" />
        </Link>
      </Button>
    </section>
  );
}
