"use client";

import { useEffect } from "react";

/** How quickly the page catches up with the wheel: the time for about two thirds of the way. Longer is softer. */
const EASE_MS = 120;
/** A wheel's "line" and the rest, in pixels, for the few devices that do not count in pixels. */
const LINE_PX = 16;

/**
 * A soft scroll for a template whose page is told as it scrolls (Horizon, owner 2026-12-22): a
 * mouse wheel or a trackpad moves the page to where it was asked, gliding there and easing out,
 * instead of jumping by steps. Only that is touched: a finger on a phone (already smooth), the
 * keyboard, the scrollbar, a link to a place on the page and the router's own moves stay the
 * browser's, and the glide stops for any of them; a wheel over a part that scrolls by itself (a
 * row, a menu, a text field), sideways, or with the zoom key held is left alone too. Nothing under
 * reduced motion and nothing with no script. Draws nothing.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.scrollingElement ?? document.documentElement;
    let target = window.scrollY;
    let current = window.scrollY;
    let frame = 0;
    let last = 0;

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const step = (now: number) => {
      const elapsed = last ? Math.min(now - last, 64) : 16;
      last = now;
      current += (target - current) * (1 - Math.exp(-elapsed / EASE_MS));
      if (Math.abs(target - current) < 0.5) current = target;
      window.scrollTo(0, current);
      frame = current === target ? 0 : requestAnimationFrame(step);
    };

    /** Whether something under the pointer would scroll itself this way: then the wheel is its. */
    const scrollsItself = (start: EventTarget | null, down: boolean): boolean => {
      for (let node = start instanceof Element ? start : null; node && node !== document.body && node !== root; node = node.parentElement) {
        if (node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement) return true;
        const { overflowY } = getComputedStyle(node);
        if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
          if (down ? node.scrollTop + node.clientHeight < node.scrollHeight - 1 : node.scrollTop > 0) return true;
        }
      }
      return false;
    };

    const onWheel = (event: WheelEvent) => {
      if (event.defaultPrevented || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (scrollsItself(event.target, event.deltaY > 0)) return;
      const unit = event.deltaMode === 1 ? LINE_PX : event.deltaMode === 2 ? window.innerHeight : 1;
      const end = root.scrollHeight - window.innerHeight;
      event.preventDefault();
      if (!frame) {
        current = window.scrollY;
        target = window.scrollY;
        last = 0;
      }
      target = Math.min(Math.max(target + event.deltaY * unit, 0), end);
      if (!frame) frame = requestAnimationFrame(step);
    };

    // A move that is not the glide's (the keyboard, the scrollbar, a link, the router): it wins.
    const onScroll = () => {
      if (frame && Math.abs(window.scrollY - current) > 2) stop();
      if (!frame) {
        current = window.scrollY;
        target = window.scrollY;
      }
    };
    const onKey = () => stop();

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onKey);
    return () => {
      stop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onKey);
    };
  }, []);
  return null;
}
