"use client";

import { Pause, Play, Shuffle } from "lucide-react";
import { agents } from "@orvistra/brand";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Button } from "@orvistra/ui/ui/button";
import type { LandingCopy } from "@/copy";
import { useBand } from "@/lib/use-band";
import { players } from "./shared";

/** The team's roles, each with what it does and a line of beats to play: tap some, press play, and they keep time together. */
export function Band({ copy }: { copy: LandingCopy }) {
  const { band } = copy.team;
  const { tune, playing, beat, togglePlaying, toggleBeat, another } = useBand();

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-3 pb-6">
        {/* As wide as the longer of its two labels, so nothing moves when it changes. */}
        <Button variant="highlight" size="lg" onClick={togglePlaying} className="rounded-xl px-5">
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          <span className="grid *:col-start-1 *:row-start-1">
            <span className={playing ? "invisible" : ""}>{band.play}</span>
            <span className={playing ? "" : "invisible"}>{band.pause}</span>
          </span>
        </Button>
        <Button variant="outline" size="lg" onClick={another} className="rounded-xl px-5">
          <Shuffle aria-hidden />
          {band.another}
        </Button>
        <span className="text-[15px] text-muted-foreground">{band.hint}</span>
      </div>
      <ul className="flex flex-col">
        {players.map((role) => {
          const { color } = agents.find((agent) => agent.id === role)!;
          const sounding = beat >= 0 && tune[role][beat];
          return (
            <li key={role} className="grid items-center gap-x-10 gap-y-4 border-t border-border py-5 lg:grid-cols-[1fr_auto]">
              <div className="flex items-center gap-4">
                <span className={`transition-transform duration-100 motion-reduce:transition-none ${sounding ? "-translate-y-1.5 -rotate-6 motion-reduce:transform-none" : ""}`}>
                  <AgentAvatar id={role} size={52} />
                </span>
                <div className="flex flex-col gap-0.5">
                  <h3 className="font-display text-lg font-semibold">{copy.roles[role].name}</h3>
                  <p className="text-[15px] leading-relaxed text-muted-foreground">{copy.roles[role].summary}</p>
                </div>
              </div>
              <div role="group" aria-label={band.beats.replace("{role}", copy.roles[role].name)} className="grid grid-cols-8 gap-1.5 md:gap-2">
                {tune[role].map((on, index) => (
                  <button
                    key={index}
                    type="button"
                    aria-pressed={on}
                    aria-label={band.beat.replace("{number}", String(index + 1))}
                    onClick={() => toggleBeat(role, index)}
                    style={on ? { backgroundColor: color, borderColor: color } : undefined}
                    className={`grid h-11 place-items-center rounded-lg border transition-transform duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none lg:w-11 ${
                      on ? "" : "border-border bg-background hover:bg-subtle"
                    } ${on && index === beat ? "scale-110 motion-reduce:transform-none" : ""}`}
                  >
                    {/* The conductor's dot, on the beat being played. */}
                    <span className={`size-3 rounded-full bg-brand-yellow ${index === beat ? "" : "invisible"}`} />
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
