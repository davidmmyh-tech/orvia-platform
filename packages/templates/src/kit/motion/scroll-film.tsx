"use client";

import { useEffect, useRef, useState } from "react";
import type { ShownPicture, ShownVideo } from "../view-types.ts";
import { filmTime, sceneProgress, type SceneWindow } from "./scene-math.ts";

/** A screen this narrow is shown the film made for a phone. Wider than this (a tablet), a tall film would lose its top and bottom, and the wide one keeps its middle. */
const PHONE = "(max-aspect-ratio: 2/3)";
/** How quickly the film catches up with the scroll: the time for about two thirds of the way. */
const EASE_MS = 90;
/** Less than this is the same picture: half a frame at 24 a second. */
const SAME = 1 / 48;

/**
 * A film played by the page's scroll (.claude/skills/templates/motion.md, "A film played by the
 * scroll"): it fills the box it is put in, inside a pinned `ScrollScene`, and shows the moment the
 * scroll has reached, forward and back; it never plays by itself.
 *
 * The server draws its first picture, which is what a page shows with no script, while the film
 * loads, where it does not load, and to a visitor whose browser asks to save data. The film is
 * fetched whole once the scene is near the screen and then moved through in memory: moving through
 * a file still arriving stops and starts. A film the team made for a scroll has every frame whole,
 * so any moment shows at once; any other video works too, less smoothly. One move is asked for at
 * a time, the next once it is shown, so a fast scroll never queues them up. Under reduced motion
 * it still follows the scrollbar, with no gliding after it.
 */
export function ScrollFilm({ video, phone = null, poster = video.poster, over = [0, 1], className = "" }: { video: ShownVideo; phone?: ShownVideo | null; poster?: ShownPicture | null; over?: SceneWindow; className?: string }) {
  const player = useRef<HTMLVideoElement>(null);
  /** The file whose pictures are on screen: until then the first picture stands. */
  const [shown, setShown] = useState<string | null>(null);
  const [from, to] = over;
  const wide = video.src;
  const tall = phone?.src ?? null;
  const tallPoster = phone?.poster ?? null;

  useEffect(() => {
    const element = player.current;
    const scene = element?.closest<HTMLElement>("[data-scene]");
    if (!element || !scene) return;
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const narrow = window.matchMedia(PHONE);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let near = false;
    let frame = 0;
    let last = 0;
    let at = 0;
    let loading: AbortController | null = null;
    let file: string | null = null;
    let asked: string | null = null;

    const target = () => {
      const box = scene.getBoundingClientRect();
      return filmTime(sceneProgress(box.top, box.height, window.innerHeight), [from, to], element.duration || 0);
    };
    const step = (now: number) => {
      frame = 0;
      if (!near || !element.duration) return;
      const goal = target();
      const elapsed = last ? Math.min(now - last, 64) : 16;
      at = still.matches ? goal : at + (goal - at) * (1 - Math.exp(-elapsed / EASE_MS));
      if (Math.abs(goal - at) < SAME) at = goal;
      if (!element.seeking && Math.abs(element.currentTime - at) >= SAME / 2) element.currentTime = at;
      last = now;
      if (at !== goal || element.seeking) ask();
      else last = 0;
    };
    function ask() {
      if (!frame) frame = requestAnimationFrame(step);
    }
    const drop = () => {
      loading?.abort();
      if (file) URL.revokeObjectURL(file);
      loading = null;
      file = null;
    };
    const load = async () => {
      const src = narrow.matches && tall ? tall : wide;
      if (asked === src) return;
      asked = src;
      drop();
      const mine = new AbortController();
      loading = mine;
      try {
        const answer = await fetch(src, { signal: mine.signal });
        if (!answer.ok) throw new Error("film");
        const bytes = await answer.blob();
        if (mine.signal.aborted) return;
        file = URL.createObjectURL(bytes);
        element.src = file;
        element.load();
      } catch {
        // The first picture stays. Asked again the next time the scene comes near.
        if (!mine.signal.aborted) asked = null;
      }
    };
    const ready = () => {
      at = target();
      element.currentTime = at;
      setShown(asked);
      ask();
    };
    const turned = () => {
      if (near) void load();
    };
    const watch = new IntersectionObserver(
      (entries) => {
        near = entries[entries.length - 1]?.isIntersecting ?? false;
        if (near) {
          void load();
          ask();
        }
      },
      { rootMargin: "100% 0px" },
    );
    watch.observe(scene);
    element.addEventListener("loadeddata", ready);
    element.addEventListener("seeked", ask);
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    narrow.addEventListener("change", turned);
    return () => {
      watch.disconnect();
      element.removeEventListener("loadeddata", ready);
      element.removeEventListener("seeked", ask);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
      narrow.removeEventListener("change", turned);
      if (frame) cancelAnimationFrame(frame);
      drop();
      element.removeAttribute("src");
      element.load();
      setShown(null);
    };
    // Only another file, or another part of the scroll, starts it again: the editor's preview redraws around it.
  }, [wide, tall, from, to]);

  // On a screen much wider than the film it stops growing, its sides fading out, so the product is never cut at the top or bottom.
  const limit = "mx-auto max-w-[200svh] [@media(min-aspect-ratio:2/1)]:mask-[linear-gradient(to_right,transparent,#000_12%,#000_88%,transparent)]";
  const fills = "absolute inset-0 h-full w-full object-cover";
  return (
    <div data-film={shown ? "ready" : "waiting"} className={`relative h-full w-full overflow-hidden ${limit} ${className}`}>
      {poster && (
        <picture>
          {tallPoster && <source media={PHONE} srcSet={tallPoster.srcSet ?? tallPoster.src} sizes="100vw" />}
          <img src={poster.src} {...(poster.srcSet ? { srcSet: poster.srcSet, sizes: "100vw" } : {})} alt="" width={poster.width ?? undefined} height={poster.height ?? undefined} loading="eager" fetchPriority="high" decoding="async" className={fills} />
        </picture>
      )}
      {/* Silent and out of the way of a screen reader: the words beside it say what it shows. */}
      <video ref={player} aria-hidden tabIndex={-1} muted playsInline preload="none" disablePictureInPicture className={`${fills} transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}
