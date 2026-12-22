"use client";

import { useEffect, useState } from "react";
import { PROGRESS_AFTER_MS, progressAt } from "@/lib/soft-navigation-rules";

/** How often the bar moves on, and how long it takes to fill and fade once the page has come. */
const STEP_MS = 200;
const FINISH_MS = 350;

/**
 * The thin bar at the top of every store's page while the next one is on its way (an in-place
 * move, or a list asked again in the browser): the platform's, the same in every template, in the
 * store's own colour (`--s-link`: its main colour where it reads on the background, else its text),
 * with a soft glow of it. It shows only after `PROGRESS_AFTER_MS`, runs on slower and slower
 * without ever ending by itself, then fills and fades when the page has come. Under reduced
 * motion it is drawn with no glide. It is a hint only (`aria-hidden`): the page says it is busy.
 */
export function NavigationProgress({ active }: { active: boolean }) {
  const [state, setState] = useState<{ value: number; phase: "off" | "running" | "finishing" }>({ value: 0, phase: "off" });
  // The page has come: a running bar fills and fades (set while drawing, as the move's end is known then).
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (!active && state.phase === "running") setState({ value: 1, phase: "finishing" });
  }

  useEffect(() => {
    if (!active) return;
    const started = performance.now();
    let ticking: ReturnType<typeof setInterval> | undefined;
    const showing = setTimeout(() => {
      const move = () => setState({ value: progressAt(performance.now() - started), phase: "running" });
      move();
      ticking = setInterval(move, STEP_MS);
    }, PROGRESS_AFTER_MS);
    return () => {
      clearTimeout(showing);
      clearInterval(ticking);
    };
  }, [active]);

  useEffect(() => {
    if (state.phase !== "finishing") return;
    const done = setTimeout(() => setState({ value: 0, phase: "off" }), FINISH_MS);
    return () => clearTimeout(done);
  }, [state.phase]);

  if (state.phase === "off") return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]">
      <div
        className={`h-full origin-left bg-s-link shadow-[0_0_10px_color-mix(in_srgb,var(--s-link)_70%,transparent),0_0_3px_color-mix(in_srgb,var(--s-link)_90%,transparent)] transition-[transform,opacity] ease-out motion-reduce:transition-none rtl:origin-right ${state.phase === "finishing" ? "opacity-0 duration-300" : "opacity-100 duration-200"}`}
        style={{ transform: `scaleX(${String(state.value)})` }}
      />
    </div>
  );
}
