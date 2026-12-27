"use client";

import { type ReactNode, useEffect, useState } from "react";

/** Scrolled less than this, the page is still at its top. */
const TOP_PX = 8;

/**
 * A header that stays at the top of the screen as the page scrolls (.claude/skills/templates/motion.md):
 * with nothing behind it while the page is at its top, so what the page opens on is seen whole,
 * and a pane that comes in behind it once the page moves under it (`pane`: the pane's colour).
 * With no script nobody can tell where the page is, so the pane is always there.
 */
export function TopBar({ children, pane, className = "" }: { children: ReactNode; pane: string; className?: string }) {
  const [top, setTop] = useState(true);
  useEffect(() => {
    const read = () => setTop(window.scrollY < TOP_PX);
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  return (
    <header data-top={top} className={`group/bar sticky top-0 z-30 ${className}`}>
      <div className="relative">
        <span aria-hidden className={`absolute inset-0 -z-10 backdrop-blur-md transition-opacity duration-300 group-data-[top=true]/bar:opacity-0 motion-reduce:transition-none [@media(scripting:none)]:!opacity-100 ${pane}`} />
        {children}
      </div>
    </header>
  );
}
