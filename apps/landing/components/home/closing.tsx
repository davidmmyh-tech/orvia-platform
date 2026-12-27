import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { localizeHref } from "@orvistra/content";
import type { SectionProps } from "./shared";

/** The page ends where the product begins: an empty message. The whole box leads to the plans, which open with the free start. */
export function Closing({ copy, locale }: SectionProps) {
  const { closing } = copy;
  return (
    <section id="start" className="mx-auto flex max-w-[1200px] flex-col items-center gap-9 px-6 py-28 text-center">
      <h2 className="max-w-[760px] font-display text-4xl font-bold leading-[1.12] text-balance md:text-[56px]">{closing.title}</h2>
      <Link
        href={localizeHref(closing.cta.href, locale)}
        className="flex w-full max-w-[680px] flex-col justify-between gap-4 rounded-3xl border border-border bg-card p-3 text-start transition-colors sm:flex-row sm:items-center sm:ps-6 hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
      >
        <span className="px-3 pt-2 text-lg text-muted-foreground sm:p-0">{closing.prompt}</span>
        <span className="flex h-[52px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-brand px-5 font-semibold text-white">
          {closing.cta.label}
          <ArrowUp className="size-5" aria-hidden />
        </span>
      </Link>
      <p className="text-[15px] text-muted-foreground">{closing.subtitle}</p>
    </section>
  );
}
