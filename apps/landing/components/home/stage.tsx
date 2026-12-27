"use client";

import { type CSSProperties, useState } from "react";
import { ArrowUp, Check, Image as ImageIcon } from "lucide-react";
import { agents } from "@orvistra/brand";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import type { LandingCopy, PlayingRole, StageScene } from "@/copy";
import { darkPanel, players } from "./shared";
import styles from "./stage.module.css";

/** When a role plays, as shares of the score's width: where it starts and how long it is. */
type Part = { from: number; length: number };

/** Who plays for each message. Each is work the Team chat can start (ai-and-chat.md, Proposals). */
const scenes: { key: StageScene; photos: boolean; parts: Partial<Record<PlayingRole, Part>> }[] = [
  {
    key: "launch",
    photos: true,
    parts: { social: { from: 0, length: 38 }, designer: { from: 0, length: 56 }, video: { from: 12, length: 88 }, web: { from: 30, length: 52 } },
  },
  { key: "store", photos: true, parts: { designer: { from: 0, length: 72 }, web: { from: 0, length: 58 }, store: { from: 0, length: 86 } } },
  { key: "product", photos: true, parts: { designer: { from: 0, length: 48 }, store: { from: 0, length: 66 }, product: { from: 0, length: 94 } } },
  { key: "week", photos: false, parts: { social: { from: 0, length: 46 }, designer: { from: 0, length: 90 } } },
];

/** The scene's clock, in milliseconds. */
const at = { message: 200, reply: 900, work: 1500, yes: 2500, score: 2800 } as const;
const SCORE_MS = 4800;
const time = (ms: number) => ({ "--at": `${ms}ms` }) as CSSProperties;

const colorOf = (role: PlayingRole) => agents.find((agent) => agent.id === role)!.color;

/** One chat, and the team playing from it. Choosing another message sends it, and the scene plays again. */
export function Stage({ copy }: { copy: LandingCopy }) {
  const { stage } = copy.hero;
  const [sent, setSent] = useState<{ key: StageScene; count: number }>({ key: "launch", count: 0 });
  const scene = scenes.find((each) => each.key === sent.key)!;
  const words = stage.scenes[scene.key];

  return (
    <figure aria-label={stage.label} className={`grid overflow-hidden rounded-3xl border lg:grid-cols-[5fr_7fr] ${darkPanel.ground}`}>
      {/* The chat */}
      <div className="flex min-w-0 flex-col gap-6 border-[#262A40] p-5 max-lg:border-b md:p-7 lg:border-e">
        <div key={sent.count} className="flex flex-1 flex-col gap-4 text-[15px] leading-relaxed lg:min-h-[372px]">
          <div
            className={`${styles.enter} flex max-w-[88%] flex-col gap-2 self-end rounded-2xl rounded-ee-md bg-[#2F5BFF] px-4 py-3 text-white`}
            style={time(at.message)}
          >
            <p>{words.message}</p>
            {scene.photos && (
              <span className="flex items-center gap-1.5 text-[13px]">
                <ImageIcon className="size-4" aria-hidden />
                {stage.photos}
              </span>
            )}
          </div>

          <div className={`${styles.enter} flex gap-3`} style={time(at.reply)}>
            <AgentAvatar id="chat" size={32} />
            <p className="flex-1">{words.reply}</p>
          </div>

          <div className={`${styles.enter} flex items-center justify-between sm:ms-11 gap-3 rounded-2xl p-3 ${darkPanel.row}`} style={time(at.work)}>
            <span className="flex gap-1">
              {players
                .filter((role) => scene.parts[role])
                .map((role) => (
                  <AgentAvatar key={role} id={role} size={30} />
                ))}
            </span>
            <span className="grid h-10 text-sm font-semibold *:col-start-1 *:row-start-1">
              <span aria-hidden className={`${styles.leave} grid place-items-center rounded-lg bg-[#2F5BFF] px-4 text-white`} style={time(at.yes)}>
                {stage.confirm}
              </span>
              <span className={`${styles.enter} flex items-center justify-center gap-1.5 whitespace-nowrap text-[#9BE8BE]`} style={time(at.yes)}>
                <Check className="size-4" aria-hidden />
                {stage.confirmed}
              </span>
            </span>
          </div>

          <div
            className={`${styles.enter} mt-auto sm:ms-11 flex flex-col gap-1 rounded-2xl bg-white p-4 text-[#0F1222]`}
            style={time(at.score + SCORE_MS)}
          >
            <p className="font-display text-lg font-semibold leading-snug">{words.ready}</p>
            <p className="text-[13px] text-[#4A4F66]">{stage.yours}</p>
          </div>
        </div>

        {/* The composer: each suggestion is a message, sent by choosing it. */}
        <div className="flex flex-col gap-2.5">
          <span className={`text-[13px] ${darkPanel.muted}`}>{stage.pick}</span>
          <div className="flex flex-wrap gap-2">
            {scenes.map((each) => (
              <button
                key={each.key}
                type="button"
                aria-pressed={each.key === sent.key}
                onClick={() => setSent({ key: each.key, count: sent.count + 1 })}
                className="flex h-11 items-center gap-2 rounded-xl border border-[#3A3F5C] px-3.5 text-sm font-medium transition-colors hover:border-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-[#0F1222]"
              >
                {stage.scenes[each.key].pick}
                <ArrowUp className="size-4" aria-hidden />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* The score: a line per role, always all of them (a role with nothing to do rests), and the conductor's dot moving over them. */}
      <div
        key={sent.count}
        className="flex min-w-0 flex-col p-5 md:p-7"
        style={{ "--score": `${SCORE_MS}ms`, "--start": `${at.score}ms` } as CSSProperties}
      >
        <p className={`pb-5 text-[13px] ${darkPanel.muted}`}>{stage.team}</p>
        <div className="relative flex flex-1 flex-col">
          <ul className="flex flex-1 flex-col">
            {players.map((role) => {
              const part = scene.parts[role];
              return (
                <li
                  key={role}
                  className="grid flex-1 content-center items-center gap-x-5 gap-y-2.5 border-t border-[#262A40] py-3 md:grid-cols-[250px_1fr]"
                >
                  <div className="flex items-center gap-3">
                    <span className={part ? undefined : "opacity-35"}>
                      <AgentAvatar id={role} size={36} />
                    </span>
                    <div className="flex min-w-0 flex-col">
                      <span className={`text-[15px] font-semibold ${part ? "" : darkPanel.muted}`}>{copy.roles[role].name}</span>
                      <span className={`text-[13px] leading-snug ${darkPanel.muted}`}>{words.parts[role] ?? stage.rests}</span>
                    </div>
                  </div>
                  <div aria-hidden className={`relative h-7 ${part ? "" : "max-md:hidden"}`}>
                    <span className="absolute inset-x-0 top-1/2 h-px bg-[#262A40]" />
                    {part && (
                      <span
                        className={`${styles.part} absolute inset-y-0 overflow-hidden rounded-lg`}
                        style={{ "--from": part.from, "--length": part.length, backgroundColor: colorOf(role) } as CSSProperties}
                      >
                        <Check
                          className={`${styles.enter} absolute end-2 top-1.5 size-4 text-white`}
                          style={time(at.score + ((part.from + part.length) / 100) * SCORE_MS)}
                        />
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div aria-hidden className="pointer-events-none absolute inset-y-0 end-0 start-[270px] max-md:hidden">
            <span className={`${styles.head} absolute inset-y-0 w-px bg-brand-yellow`}>
              <span className="absolute -start-[7px] -top-[7px] size-[15px] rounded-full bg-brand-yellow" />
            </span>
          </div>
        </div>
      </div>
    </figure>
  );
}
