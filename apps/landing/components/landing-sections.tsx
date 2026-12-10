import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { agents as brandAgents } from "@orvia/brand";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import {
  localizeHref,
  t,
  type AgentRef,
  type LandingContent,
  type Locale,
  type TaskTone,
} from "@orvia/content";

type SectionProps = {
  content: LandingContent;
  locale: Locale;
};

/** Agent avatar shapes, by agent id. Colors come from @orvia/brand. */
const shapes: Record<AgentRef, string> = {
  strategist: "M12 3l9 16H3z",
  copywriter: "M5 5h14v14H5z",
  designer: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  "web-builder": "M12 2l3 7h7l-5.5 4.5 2 7.5-6.5-4.5-6.5 4.5 2-7.5L2 9h7z",
  social: "M4 12a8 8 0 0 1 16 0v8H4z",
  analyst: "M3 20V10l5-6 5 6 5-6 3 4v12z",
};

function colorOf(id: AgentRef) {
  return brandAgents.find((a) => a.id === id)?.color ?? "#2F5BFF";
}

function AgentAvatar({ id, size }: { id: AgentRef; size: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-xl"
      style={{ width: size, height: size, backgroundColor: colorOf(id) }}
    >
      <svg width={size * 0.45} height={size * 0.45} viewBox="0 0 24 24" fill="#FFFFFF">
        <path d={shapes[id]} />
      </svg>
    </span>
  );
}

/* Status pills inside the team-room panel. The panel is dark in both themes. */
const toneClass: Record<TaskTone, string> = {
  done: "bg-[#1F4D37] text-[#9BE8BE]",
  working: "bg-[#1C2C66] text-[#BFD0FF]",
  queued: "bg-[#2A2E45] text-[#C9CCE0]",
};

export function Hero({ content, locale }: SectionProps) {
  const { hero } = content;
  const room = hero.room;

  return (
    <section className="mx-auto grid max-w-[1200px] items-center gap-16 px-6 pb-28 pt-20 lg:grid-cols-2">
      <div className="flex flex-col gap-7">
        <Badge
          variant="secondary"
          className="self-start rounded-full bg-chip-bg px-3 py-1.5 text-[13px] font-semibold text-chip-fg hover:bg-chip-bg"
        >
          {t(hero.eyebrow, locale)}
        </Badge>
        <h1 className="font-display text-5xl font-bold leading-[1.04] tracking-[-0.03em] text-balance md:text-6xl">
          {t(hero.headline, locale)}
        </h1>
        <p className="max-w-[520px] text-lg leading-relaxed text-muted-foreground">
          {t(hero.subheadline, locale)}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg" className="h-auto rounded-xl bg-brand px-[26px] py-4 text-base font-semibold text-white hover:bg-brand/90">
            <Link href={localizeHref(hero.primaryCta.href, locale)}>{t(hero.primaryCta.label, locale)}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-auto rounded-xl border-border px-6 py-4 text-base font-semibold">
            <Link href={localizeHref(hero.secondaryCta.href, locale)}>{t(hero.secondaryCta.label, locale)}</Link>
          </Button>
        </div>
      </div>

      {/* Decorative preview of the product. Hidden from assistive tech and inert, so it takes no focus. */}
      <div
        aria-hidden="true"
        inert
        className="flex flex-col gap-4 rounded-3xl border border-[#262A40] bg-[#0F1222] p-6 text-[#F4F3FA]"
      >
        <div className="flex items-center justify-between text-[13px] text-[#A9ADC4]">
          <span>{t(room.title, locale)}</span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#3DD68C]" />
            {t(room.live, locale)}
          </span>
        </div>

        {room.tasks.map((item) => (
          <div key={item.agent} className="flex items-center gap-3.5 rounded-[14px] bg-[#1C2036] p-3">
            <AgentAvatar id={item.agent} size={40} />
            <div className="flex flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-semibold">
                {t(brandName(item.agent, content), locale)}
              </span>
              <span className="text-[13px] text-[#A9ADC4]">{t(item.task, locale)}</span>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${toneClass[item.tone]}`}>
              {t(item.status, locale)}
            </span>
          </div>
        ))}

        <div className="flex flex-col gap-3 rounded-2xl bg-white p-[18px] text-[#0F1222]">
          <span className="text-[13px] font-medium text-[#4A4F66]">
            {t(room.approval.from, locale)}
          </span>
          <p className="font-display text-[21px] font-semibold leading-[1.3]">
            {t(room.approval.draft, locale)}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="h-11 flex-1 rounded-[10px] bg-[#2F5BFF] text-sm font-semibold text-white"
            >
              {t(room.approval.approve, locale)}
            </button>
            <button
              type="button"
              className="h-11 flex-1 rounded-[10px] border border-[#DCDAE8] bg-white text-sm font-semibold text-[#0F1222]"
            >
              {t(room.approval.requestChanges, locale)}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The team-room rows show the agent's name from the team list. */
function brandName(id: AgentRef, content: LandingContent) {
  return content.team.agents.find((a) => a.id === id)?.name ?? { en: id, ar: id };
}

export function How({ content, locale }: SectionProps) {
  return (
    <section id="how" className="border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-14 px-6 py-24 md:py-[104px]">
        <h2 className="max-w-[680px] font-display text-4xl font-bold leading-[1.15] tracking-[-0.03em] md:text-[44px]">
          {t(content.how.title, locale)}
        </h2>
        <ol className="grid gap-10 md:grid-cols-3">
          {content.how.steps.map((step, index) => (
            <li key={index} className="flex flex-col gap-3 border-t-2 border-brand pt-5">
              <span className="font-display text-[15px] font-bold text-brand">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="font-display text-2xl font-semibold">{t(step.title, locale)}</h3>
              <p className="text-base leading-relaxed text-muted-foreground">{t(step.body, locale)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Team({ content, locale }: SectionProps) {
  return (
    <section id="team" className="border-y border-border bg-card">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-14 px-6 py-24 md:py-[104px]">
        <div className="flex max-w-[640px] flex-col gap-3.5">
          <h2 className="font-display text-4xl font-bold leading-[1.15] tracking-[-0.03em] md:text-[44px]">
            {t(content.team.title, locale)}
          </h2>
          <p className="text-lg leading-relaxed text-muted-foreground">
            {t(content.team.subtitle, locale)}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {content.team.agents.map((agent) => (
            <div
              key={agent.id}
              className="flex items-start gap-[18px] rounded-[20px] border border-border bg-background p-6"
            >
              <AgentAvatar id={agent.id} size={52} />
              <div className="flex flex-1 flex-col gap-1.5">
                <h3 className="font-display text-lg font-semibold">{t(agent.name, locale)}</h3>
                <p className="text-[15px] leading-relaxed text-muted-foreground">
                  {t(agent.summary, locale)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Closing({ content, locale }: SectionProps) {
  return (
    <section id="start" className="mx-auto flex max-w-[1200px] flex-col items-center gap-5 px-6 py-28 text-center">
      <h2 className="max-w-[720px] font-display text-4xl font-bold leading-[1.12] tracking-[-0.03em] md:text-5xl">
        {t(content.closing.title, locale)}
      </h2>
      <p className="text-lg leading-relaxed text-muted-foreground">
        {t(content.closing.subtitle, locale)}
      </p>
      <Button asChild size="lg" className="mt-2 h-auto rounded-xl bg-brand px-[30px] py-[18px] text-base font-semibold text-white hover:bg-brand/90">
        <Link href={localizeHref(content.closing.cta.href, locale)}>
          {t(content.closing.cta.label, locale)}
          <ArrowRight className="rtl:rotate-180" />
        </Link>
      </Button>
    </section>
  );
}
