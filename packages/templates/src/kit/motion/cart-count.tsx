"use client";

import { useEffect, useState } from "react";
import type { CatalogView } from "../catalog.ts";

/** Told to the page by what changed the cart in place (`AddInPlace`), with how many items it holds now. */
export const CART_CHANGED = "orvistra:cart";

/**
 * The mark on the cart's link: how many items the shopper's cart holds, drawn only when it holds
 * some (`CatalogView.cartCount`). Where every visitor's page shows the same cart (the demo) the
 * number is drawn by the server; else the browser asks the store's own host for it when the page
 * shows and again when the shopper comes back to it, since a kept page is the same for everyone.
 * With no script the link is there with no mark. Inside the link, so a screen reader reads its
 * name then the number ("Cart 2").
 */
export function CartCount({ count, className = "" }: { count: CatalogView["cartCount"]; className?: string }) {
  const known = count && "known" in count ? count.known : null;
  const from = count && "from" in count ? count.from : null;
  const [asked, setAsked] = useState<number | null>(null);

  useEffect(() => {
    if (!from) return;
    let live = true;
    const ask = () => {
      fetch(from, { credentials: "same-origin", cache: "no-store" })
        .then((res) => (res.ok ? (res.json() as Promise<{ count?: unknown }>) : null))
        .then((body) => {
          if (live && typeof body?.count === "number") setAsked(body.count);
        })
        .catch(() => undefined);
    };
    ask();
    const again = () => {
      if (document.visibilityState === "visible") ask();
    };
    const changed = (event: Event) => {
      const now: unknown = event instanceof CustomEvent ? event.detail : null;
      if (typeof now === "number") setAsked(now);
    };
    window.addEventListener(CART_CHANGED, changed);
    window.addEventListener("pageshow", ask);
    document.addEventListener("visibilitychange", again);
    return () => {
      live = false;
      window.removeEventListener(CART_CHANGED, changed);
      window.removeEventListener("pageshow", ask);
      document.removeEventListener("visibilitychange", again);
    };
  }, [from]);

  const shown = known ?? asked;
  if (!shown) return null;
  return (
    <span className={className}>
      {shown > 99 ? "99+" : shown}
    </span>
  );
}
