"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Slim progress bar at the top of the page while a navigation is loading.
 * Starts when an internal link is clicked, completes when the new page renders.
 * For a full page load (language switch) it runs until the browser leaves the page.
 * Drives the DOM directly through a ref, so it causes no React re-renders.
 */
export function TopLoader() {
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const progress = useRef(0);

  // A new pathname means the navigation finished: complete the bar.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar || progress.current === 0) return;
    window.clearInterval(timer.current);
    progress.current = 0;
    bar.style.transform = "scaleX(1)";
    const hide = window.setTimeout(() => {
      bar.style.opacity = "0";
      window.setTimeout(() => {
        bar.style.transition = "none";
        bar.style.transform = "scaleX(0)";
      }, 250);
    }, 200);
    return () => window.clearTimeout(hide);
  }, [pathname]);

  useEffect(() => {
    function start() {
      const bar = barRef.current;
      if (!bar) return;
      window.clearInterval(timer.current);
      progress.current = 0.1;
      bar.style.transition = "transform 200ms ease-out, opacity 250ms ease";
      bar.style.opacity = "1";
      bar.style.transform = `scaleX(${progress.current})`;
      // Ease toward 90% while waiting; the last stretch waits for the page.
      timer.current = window.setInterval(() => {
        progress.current += (0.9 - progress.current) * 0.1;
        bar.style.transform = `scaleX(${progress.current})`;
      }, 200);
    }

    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Same page (only the hash changes): nothing to load.
      if (url.pathname === window.location.pathname) return;
      start();
    }

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.clearInterval(timer.current);
    };
  }, []);

  return (
    <div
      ref={barRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] origin-left bg-brand opacity-0 shadow-[0_0_8px_var(--orvistra-blue)] rtl:origin-right"
      style={{ transform: "scaleX(0)" }}
    />
  );
}
