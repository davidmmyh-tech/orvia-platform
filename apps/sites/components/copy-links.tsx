"use client";

import { useEffect, useState } from "react";

/**
 * The one script a store's page has for sharing: a button a template marks with `data-copy` copies
 * that address. The platform's, so no template carries a script; with none, the button does
 * nothing and the address bar still has the link. What happened is said for a screen reader, and
 * the button itself is left as it was, so nothing around it moves.
 */
export function CopyLinks({ copied }: { copied: string }) {
  const [said, setSaid] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onClick = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-copy]") : null;
      const address = button?.dataset.copy;
      if (!button || !address) return;
      void navigator.clipboard?.writeText(address).then(() => {
        button.dataset.copied = "true";
        setSaid(copied);
        clearTimeout(timer);
        timer = setTimeout(() => {
          delete button.dataset.copied;
          setSaid("");
        }, 2500);
      });
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      clearTimeout(timer);
    };
  }, [copied]);
  return (
    // A quiet live region, there before anything is said so it is read out; not a `status` of the page's own.
    <p aria-live="polite" data-testid="copy-status" className={said ? "fixed start-1/2 bottom-6 z-20 -translate-x-1/2 rounded-store bg-s-ink px-4 py-2 text-sm text-s-bg rtl:translate-x-1/2" : "sr-only"}>
      {said}
    </p>
  );
}
