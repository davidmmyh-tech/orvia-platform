import Link from "next/link";
import { Check, ShoppingBag } from "lucide-react";
import { localizeHref } from "@orvistra/content";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import type { HeroRow, LandingRole } from "@/copy";
import { darkPanel, darkTone, type DarkTone, type SectionProps } from "./shared";

/** The workspace panel's rows: one from each part of the flow, marketing to store. */
const rows: { key: HeroRow; role: LandingRole; tone: DarkTone }[] = [
  { key: "plan", role: "strategist", tone: "done" },
  { key: "posts", role: "social", tone: "done" },
  { key: "site", role: "web", tone: "working" },
  { key: "products", role: "store", tone: "review" },
];

export function Hero({ copy, locale }: SectionProps) {
  const { hero } = copy;
  const panel = hero.panel;

  return (
    <section className="mx-auto grid max-w-[1200px] items-center gap-16 px-6 pb-28 pt-20 lg:grid-cols-2">
      <div className="flex flex-col gap-7">
        <Badge variant="chip" className="self-start py-1.5">
          {hero.eyebrow}
        </Badge>
        <h1 className="font-display text-5xl font-bold leading-[1.04] text-balance md:text-6xl">{hero.headline}</h1>
        <p className="max-w-[520px] text-lg leading-relaxed text-muted-foreground">{hero.subheadline}</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg" className="h-auto rounded-xl bg-brand px-[26px] py-4 text-base font-semibold text-white hover:bg-brand/90">
            <Link href={localizeHref(hero.primaryCta.href, locale)}>{hero.primaryCta.label}</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-auto rounded-xl border-border px-6 py-4 text-base font-semibold">
            <Link href={localizeHref(hero.secondaryCta.href, locale)}>{hero.secondaryCta.label}</Link>
          </Button>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-muted-foreground">
          {hero.points.map((point) => (
            <li key={point} className="flex items-center gap-2">
              <Check className="size-4 text-brand-text" aria-hidden />
              {point}
            </li>
          ))}
        </ul>
      </div>

      {/* Decorative preview of the product. Hidden from assistive tech and inert, so it takes no focus. */}
      <div aria-hidden="true" inert className={`flex flex-col gap-4 rounded-3xl border p-6 ${darkPanel.ground}`}>
        <div className={`flex items-center justify-between text-[13px] ${darkPanel.muted}`}>
          <span>{panel.title}</span>
          <span className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${darkPanel.live}`} />
            {panel.live}
          </span>
        </div>

        {rows.map((row) => (
          <div key={row.key} className={`flex items-center gap-3.5 rounded-[14px] p-3 ${darkPanel.row}`}>
            <AgentAvatar id={row.role} size={40} />
            <div className="flex flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-semibold">{copy.roles[row.role].name}</span>
              <span className={`text-[13px] ${darkPanel.muted}`}>{panel.rows[row.key].task}</span>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${darkTone[row.tone]}`}>{panel.rows[row.key].status}</span>
          </div>
        ))}

        <div className="flex flex-col gap-3 rounded-2xl bg-white p-[18px] text-[#0F1222]">
          <span className="text-[13px] font-medium text-[#4A4F66]">{panel.approval.from}</span>
          <p className="font-display text-[21px] font-semibold leading-[1.3]">{panel.approval.draft}</p>
          <div className="flex gap-2">
            <span className="grid h-11 flex-1 place-items-center rounded-[10px] bg-[#2F5BFF] text-sm font-semibold text-white">
              {panel.approval.approve}
            </span>
            <span className="grid h-11 flex-1 place-items-center rounded-[10px] border border-[#DCDAE8] bg-white text-sm font-semibold">
              {panel.approval.requestChanges}
            </span>
          </div>
        </div>

        <div className={`flex items-center gap-3.5 rounded-[14px] p-3 ${darkPanel.row}`}>
          <span className="grid size-10 place-items-center rounded-xl bg-brand-yellow text-on-yellow">
            <ShoppingBag className="size-5" />
          </span>
          <div className="flex flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-semibold">{panel.order.label}</span>
            <span className={`text-[13px] ${darkPanel.muted}`}>{panel.order.detail}</span>
          </div>
          <span dir="ltr" className={`text-[13px] font-semibold ${darkPanel.muted}`}>
            #1042
          </span>
        </div>
      </div>
    </section>
  );
}
