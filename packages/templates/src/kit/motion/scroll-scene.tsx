"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { reelFocus, reelOffset, type SceneWindow, sceneProgress, stepValues, within } from "./scene-math.ts";

/**
 * A pinned scroll scene (.claude/skills/templates/motion.md, "Scroll scenes"): the motion kit's
 * `<PinnedStage>` and `<Reel>` in one part. The server draws the whole section in its still state,
 * which is what a page with no script shows. Once script runs the section says so
 * (`data-scene="live"`), so the template's own classes can make it tall and pin its inside, and
 * each frame the page moved it writes its progress as CSS variables on itself: `--p` (0–1) and one
 * per step, settled (`--rise` for a step named `rise`). The template's markup does the rest in CSS,
 * reading each variable with its final value as the fallback (`var(--rise, 1)`), so nothing is ever
 * hidden for want of a script.
 *
 * With `reel`, a row marked `data-reel` inside it is moved sideways over that window of the
 * progress (`--reel-x`, and `--reel` 0–1 for a bar), the reading direction in either language,
 * and each of its `data-reel-item`s is told how far it is from the middle (`--off` signed, `--dim`
 * 0–1). The row's parent is the box it travels in.
 *
 * It reads only the scroll position and the layout, runs only while it is near the screen and the
 * page moves, and stops everything when it leaves the page (in-place navigation). The browser keeps
 * the scroll: under reduced motion the scene still follows the scrollbar, with no smoothing.
 */
export function ScrollScene({ steps = {}, reel, className = "", id, labelledBy, children }: { steps?: Readonly<Record<string, SceneWindow>>; reel?: SceneWindow; className?: string; id?: string; labelledBy?: string; children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const [live, setLive] = useState(false);
  // What the scene plays, as a value: the editor's preview redraws with new props, and only a new choreography starts it again.
  const plan = JSON.stringify({ steps, reel: reel ?? null });

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const { steps: windows, reel: reelWindow } = JSON.parse(plan) as { steps: Record<string, SceneWindow>; reel: SceneWindow | null };
    let visible = false;
    let frame = 0;
    let last = -1;
    let dirty = true;
    const written = new Set<HTMLElement>();
    setLive(true);

    const write = (target: HTMLElement, name: string, value: string) => {
      target.style.setProperty(name, value);
      written.add(target);
    };

    const draw = () => {
      frame = 0;
      if (!visible) return;
      const box = element.getBoundingClientRect();
      const p = sceneProgress(box.top, box.height, window.innerHeight);
      if (p === last && !dirty) return;
      last = p;
      dirty = false;
      for (const [name, value] of stepValues(p, windows)) write(element, name, value);
      if (!reelWindow) return;
      const row = element.querySelector<HTMLElement>("[data-reel]");
      const frameBox = row?.parentElement?.getBoundingClientRect();
      if (!row || !frameBox) return;
      const k = within(p, reelWindow);
      write(element, "--reel", String(Math.round(k * 10_000) / 10_000));
      write(element, "--reel-x", `${Math.round(reelOffset(k, row.scrollWidth, frameBox.width, getComputedStyle(element).direction === "rtl"))}px`);
      const middle = frameBox.left + frameBox.width / 2;
      for (const item of Array.from(row.querySelectorAll<HTMLElement>("[data-reel-item]"))) {
        const at = item.getBoundingClientRect();
        const { off, dim } = reelFocus(at.left + at.width / 2, middle, frameBox.width);
        write(item, "--off", off.toFixed(3));
        write(item, "--dim", dim.toFixed(3));
      }
    };
    const ask = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const changed = () => {
      dirty = true;
      ask();
    };

    const near = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible) changed();
      },
      { rootMargin: "200px 0px" },
    );
    near.observe(element);
    const resized = new ResizeObserver(changed);
    resized.observe(element);
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", changed);
    return () => {
      near.disconnect();
      resized.disconnect();
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", changed);
      if (frame) cancelAnimationFrame(frame);
      for (const target of written) for (const name of Array.from({ length: target.style.length }, (_, at) => target.style.item(at))) if (name.startsWith("--")) target.style.removeProperty(name);
      setLive(false);
    };
  }, [plan]);

  return (
    <section ref={root} id={id} aria-labelledby={labelledBy} data-scene={live ? "live" : "still"} className={className}>
      {children}
    </section>
  );
}
