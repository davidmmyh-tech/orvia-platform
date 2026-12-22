"use client";

import { useIsFetching } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { formAddress, STALLED_MS, softTarget } from "@/lib/soft-navigation-rules";
import { NavigationProgress } from "./navigation-progress";

/**
 * Opens the store's own pages in place (docs/features/commerce/storefront-catalog.md, "In place"):
 * a link or a search or filter form of this store is followed by the app's router, with no full
 * reload, and a filter or a sort keeps the reader where they are. The platform's, like
 * `CopyLinks`: no template carries a script, and with none every link and form works as it is.
 * Left to the browser: another site, a new tab, a download, another language (its document says
 * its own language and direction), and any form that sends something.
 *
 * While the next page is on its way, the bar at the top shows it (`NavigationProgress`), as it does
 * while a list is asked again in the browser; the page stays as it was and can still be used, and
 * a newer click replaces the move. A page that has not come after `STALLED_MS` (a slow server, a
 * lost answer) is loaded the browser's own way, so no shopper is left on a bar that never ends.
 * Inside the store's `QueryProvider`.
 */
export function SoftNavigation() {
  const router = useRouter();
  const [moving, startMoving] = useTransition();
  const listing = useIsFetching() > 0;
  // Where the last move was going, for the browser to load itself if the move stalls.
  const going = useRef<string | null>(null);

  useEffect(() => {
    const go = (address: URL): boolean => {
      const target = softTarget(address, new URL(window.location.href));
      if (!target) return false;
      going.current = target.to;
      startMoving(() => router.push(target.to, { scroll: !target.keepScroll }));
      return true;
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download") || link.hreflang) return;
      if (go(new URL(link.href))) event.preventDefault();
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target;
      if (event.defaultPrevented || !(form instanceof HTMLFormElement) || form.method.toLowerCase() !== "get" || (form.target && form.target !== "_self")) return;
      const fields = new FormData(form, event.submitter);
      if (go(formAddress(new URL(form.action), fields.entries()))) event.preventDefault();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit);
    };
  }, [router]);

  // While the next page is on its way the page says it is busy; a move that stalls is finished by the browser.
  useEffect(() => {
    document.documentElement.toggleAttribute("aria-busy", moving || listing);
  }, [moving, listing]);
  useEffect(() => {
    if (!moving) return;
    const stalled = setTimeout(() => {
      if (going.current) window.location.assign(going.current);
    }, STALLED_MS);
    return () => clearTimeout(stalled);
  }, [moving]);
  return <NavigationProgress active={moving || listing} />;
}
