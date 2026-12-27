"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

/**
 * A row of things that goes on past the edge (.claude/skills/templates/motion.md): it scrolls
 * sideways by itself, by touch, a wheel or the keyboard, and with no script; on top, two buttons
 * move it by a screenful, drawn only once the browser knows there is more on that side. Works
 * from either direction of reading. `className`: the list's own; its items are the caller's `li`s.
 */
export function Rail({ children, label, words, className = "", buttonClassName = "" }: { children: ReactNode; label: string; words: { back: string; on: string }; className?: string; buttonClassName?: string }) {
  const list = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ back: false, on: false });

  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const read = () => {
      // Right to left, the distance scrolled is told as a negative number.
      const done = Math.abs(element.scrollLeft);
      const room = element.scrollWidth - element.clientWidth;
      setMore((was) => {
        const now = { back: done > 4, on: done < room - 4 };
        return was.back === now.back && was.on === now.on ? was : now;
      });
    };
    read();
    element.addEventListener("scroll", read, { passive: true });
    const size = new ResizeObserver(read);
    size.observe(element);
    return () => {
      element.removeEventListener("scroll", read);
      size.disconnect();
    };
  }, []);

  const move = (way: 1 | -1) => {
    const element = list.current;
    if (!element) return;
    const onward = getComputedStyle(element).direction === "rtl" ? -way : way;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollBy({ left: onward * element.clientWidth * 0.85, behavior: calm ? "auto" : "smooth" });
  };
  const arrow = (way: 1 | -1) => (
    <button type="button" onClick={() => move(way)} aria-label={`${way === 1 ? words.on : words.back}: ${label}`} className={`absolute top-1/2 z-10 -translate-y-1/2 ${way === 1 ? "end-1 rtl:-scale-x-100" : "start-1 -scale-x-100 rtl:scale-x-100"} ${buttonClassName}`}>
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-5">
        <path d="m9 5 7 7-7 7" />
      </svg>
    </button>
  );

  return (
    <div className="relative">
      <ul ref={list} aria-label={label} className={className}>
        {children}
      </ul>
      {more.back && arrow(-1)}
      {more.on && arrow(1)}
    </div>
  );
}
