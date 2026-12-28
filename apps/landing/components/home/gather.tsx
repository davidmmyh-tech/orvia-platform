"use client";

import { type CSSProperties, type PointerEvent, useEffect, useRef } from "react";
import { logoShape } from "@orvistra/brand";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import type { PlayingRole } from "@/copy";
import styles from "./gather.module.css";
import type { SectionProps } from "./shared";

/**
 * Where each shape lies before it gathers (`x`, `y` in hundredths of the scene from its middle),
 * how far it is turned, and how much it follows the pointer. The order is their order round the
 * ring, clockwise from the gap where the conductor's dot lands.
 */
const pieces: { role: PlayingRole; x: number; y: number; turn: number; depth: number }[] = [
  { role: "social", x: 31, y: -21, turn: 38, depth: 26 },
  { role: "designer", x: 34, y: 17, turn: -30, depth: 14 },
  { role: "video", x: 5, y: 29, turn: 24, depth: 34 },
  { role: "web", x: -31, y: 20, turn: -48, depth: 18 },
  { role: "store", x: -33, y: -18, turn: 20, depth: 30 },
  { role: "product", x: -3, y: -8, turn: -26, depth: 40 },
];

/** Seven places round the ring: the dot has the one at the top right (-45°), each shape one of the rest. */
const angle = (index: number) => ((-45 + ((index + 1) * 360) / 7) * Math.PI) / 180;

const between = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
const smooth = (value: number) => value * value * (3 - 2 * value);

/** Scattered work gathers, as the page scrolls, into the Orvistra mark: the ring is your team, the dot conducts. */
export function Gather({ copy }: Pick<SectionProps, "copy">) {
  const { gather } = copy;
  const track = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = track.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    element.classList.add(styles.moving!);
    let frame = 0;
    // Drawn from where the page is and nothing else, so the scene can never be passed while it still moves.
    const draw = () => {
      frame = 0;
      const box = element.getBoundingClientRect();
      const progress = between(-box.top, 0, box.height - window.innerHeight);
      element.style.setProperty("--g", smooth(between(progress, 0.06, 0.42)).toFixed(4));
      element.style.setProperty("--r", smooth(between(progress, 0.4, 0.8)).toFixed(4));
      // The dot falls, so it gathers speed.
      element.style.setProperty("--d", (between(progress, 0.78, 0.92) ** 2).toFixed(4));
    };
    const ask = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
      element.classList.remove(styles.moving!);
    };
  }, []);

  function follow(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse") return;
    track.current?.style.setProperty("--mx", (event.clientX / window.innerWidth - 0.5).toFixed(3));
    track.current?.style.setProperty("--my", (event.clientY / window.innerHeight - 0.5).toFixed(3));
  }

  return (
    <section ref={track} onPointerMove={follow} className={`${styles.track} bg-[#0F1222] text-[#F4F3FA]`}>
      <div className={`${styles.scene} overflow-hidden`}>
        <h2 className="absolute inset-x-0 top-[13%] grid px-6 text-center font-display text-3xl font-bold leading-[1.15] text-balance *:col-start-1 *:row-start-1 md:text-5xl">
          <span className={styles.before}>{gather.before}</span>
          <span className={styles.after}>{gather.after}</span>
        </h2>
        <div className={styles.mark}>
          <svg aria-hidden viewBox={logoShape.viewBox} fill="none" className={styles.ring}>
            <path d={logoShape.ring} pathLength={1} stroke="#2F5BFF" strokeWidth={0.5} strokeLinecap="round" />
          </svg>
          {pieces.map((piece, index) => (
            <div
              key={piece.role}
              className={`${styles.piece} flex w-32 flex-col items-center md:w-52`}
              style={
                {
                  "--x": piece.x,
                  "--y": piece.y,
                  "--turn": piece.turn,
                  "--depth": piece.depth,
                  "--cos": Math.cos(angle(index)).toFixed(4),
                  "--sin": Math.sin(angle(index)).toFixed(4),
                } as CSSProperties
              }
            >
              <span className={styles.shape}>
                <AgentAvatar id={piece.role} size={64} />
              </span>
              {/* Out of the flow, so the shape alone sits on the ring. */}
              <span className={`${styles.worry} absolute top-full mt-4 text-center text-[13px] leading-snug text-[#A9ADC4] md:text-[15px]`}>
                {gather.worries[piece.role]}
              </span>
            </div>
          ))}
          <span aria-hidden className={`${styles.dot} bg-brand-yellow`} />
        </div>
      </div>
    </section>
  );
}
