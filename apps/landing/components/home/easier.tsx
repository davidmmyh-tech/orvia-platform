"use client";

import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import type { PlayingRole } from "@/copy";
import { darkPanel, SectionHeading, type SectionProps } from "./shared";

/** Who made each thing the one message brought back, in the order of the copy's list. */
const MADE_BY: PlayingRole[] = ["social", "designer", "video", "web"];

/**
 * The same job two ways, both to be tried: with AI tools the visitor ticks off every chore, with
 * Orvistra there is one button to press. The point is felt in the fingers before it is read.
 */
export function Easier({ copy }: Pick<SectionProps, "copy">) {
  const { easier } = copy;
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  const [approved, setApproved] = useState(false);
  const total = easier.tools.chores.length;
  const count = (done: number, of: number) => easier.count.replace("{done}", String(done)).replace("{total}", String(of));
  const tick = (at: number) =>
    setTicked((now) => {
      const next = new Set(now);
      if (!next.delete(at)) next.add(at);
      return next;
    });

  return (
    <section id="easier" className="scroll-mt-24 border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-6 py-24 md:py-[104px]">
        <SectionHeading title={easier.title} subtitle={easier.subtitle} />
        <div className="grid items-stretch gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-6 md:p-8">
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="font-display text-xl font-semibold">{easier.tools.title}</h3>
              <span role="status" className="shrink-0 text-[15px] tabular-nums text-muted-foreground">
                {count(ticked.size, total)}
              </span>
            </div>
            <ul className="flex flex-col gap-1">
              {easier.tools.chores.map((chore, at) => {
                const done = ticked.has(at);
                return (
                  <li key={chore}>
                    <button
                      type="button"
                      aria-pressed={done}
                      onClick={() => tick(at)}
                      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-start text-[15px] transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-lg border transition-colors ${done ? "border-brand bg-brand text-white" : "border-border"}`}>
                        {done && <Check className="size-4" />}
                      </span>
                      <span className={done ? "text-muted-foreground line-through" : undefined}>{chore}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-auto min-h-12 text-[15px] text-muted-foreground">{ticked.size === total ? easier.tools.finished : easier.tools.hint}</p>
          </div>

          <div className={`flex flex-col gap-5 rounded-3xl border p-6 md:p-8 ${darkPanel.ground}`}>
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="font-display text-xl font-semibold">{easier.ours.title}</h3>
              <span role="status" className={`shrink-0 text-[15px] tabular-nums ${darkPanel.muted}`}>
                {count(approved ? 1 : 0, 1)}
              </span>
            </div>
            <p className="ms-auto max-w-[85%] rounded-2xl rounded-ee-md bg-brand px-4 py-3 text-[15px] text-white">{easier.ours.message}</p>
            <ul className="flex flex-col gap-2">
              {easier.ours.made.map((made, at) => (
                <li key={made} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] ${darkPanel.row}`}>
                  <AgentAvatar id={MADE_BY[at]!} size={28} />
                  <span className="flex-1">{made}</span>
                  <Check aria-hidden className={`size-5 text-[#3DD68C] transition-opacity ${approved ? "opacity-100" : "opacity-0"}`} />
                </li>
              ))}
            </ul>
            <div className="mt-auto flex min-h-12 flex-wrap items-center justify-between gap-3">
              <p className={`text-[15px] ${darkPanel.muted}`}>{approved ? easier.ours.finished : easier.ours.hint}</p>
              <button
                type="button"
                onClick={() => setApproved(!approved)}
                className="flex h-12 items-center gap-2 rounded-xl bg-brand-yellow px-5 font-semibold text-[#0F1222] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-yellow"
              >
                {approved ? <RotateCcw aria-hidden className="size-5" /> : <Check aria-hidden className="size-5" />}
                {approved ? easier.ours.again : easier.ours.approve}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
