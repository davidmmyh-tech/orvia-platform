"use client";

import { type ShownPage, usedQuery } from "@orvistra/templates";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { listView } from "@/lib/catalog-view";
import type { LiveListSeed } from "@/lib/catalog-page";
import { type LiveListAnswer, liveListAddress, liveListKey, liveQuery } from "@/lib/live-list-rules";
import { type PageExtra, usesOf } from "@/lib/site";
import { storefrontText } from "@/lib/storefront-text";
import { StorePage } from "./store-page";

type Props = { seed: LiveListSeed; api: string; page: ShownPage; base: string } & Omit<PageExtra, "catalog"> & { shop: NonNullable<PageExtra["catalog"]> };

/**
 * A list page (the whole store, a category, a search) once it is in the browser
 * (docs/features/commerce/storefront-catalog.md, "Lists in the browser"). The server drew it
 * first, products and all, and hands its answer over as the query's first one, so nothing is
 * asked again on load. After that a filter, a sort, another page or the price form changes the
 * address in place, and the list is asked of the store's own host (TanStack Query) and drawn by
 * the template here, the old one kept on screen until the new one is in. The links and forms are
 * the same as with no script, which still works.
 */
export function LiveList({ seed, api, page, base, shop, ...extra }: Props) {
  const params = useSearchParams();
  // Read as the page read it: without what the template does not offer.
  const query = useMemo(() => usedQuery(liveQuery(seed.route, new URLSearchParams(params.toString())), usesOf(seed.context.site)), [params, seed.route, seed.context.site]);
  const first = liveListAddress(api, seed.route, seed.query) === liveListAddress(api, seed.route, query);

  const answer = useQuery({
    queryKey: liveListKey(api, seed.route, query),
    queryFn: async ({ signal }): Promise<LiveListAnswer> => {
      const res = await fetch(liveListAddress(api, seed.route, query), { signal, headers: { accept: "application/json" } });
      if (res.status === 404) return { kind: "missing" };
      if (!res.ok) throw new Error(`The list answered ${String(res.status)}`);
      return (await res.json()) as LiveListAnswer;
    },
    initialData: first ? seed.answer : undefined,
    placeholderData: keepPreviousData,
  });

  // A link or the price form that changes only this list's parameters: the address changes in place, and the query follows it.
  useEffect(() => {
    const here = () => new URL(window.location.href);
    const stay = (address: URL, event: Event) => {
      if (address.origin !== here().origin || address.pathname !== here().pathname) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.history.pushState(null, "", `${address.pathname}${address.search}`);
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("main a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hreflang || new URL(link.href).hash) return;
      stay(new URL(link.href), event);
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target;
      if (event.defaultPrevented || !(form instanceof HTMLFormElement) || form.method.toLowerCase() !== "get") return;
      const address = new URL(form.action);
      const search = new URLSearchParams();
      for (const [name, value] of new FormData(form, event.submitter)) if (typeof value === "string") search.append(name, value);
      address.search = search.toString();
      stay(address, event);
    };
    // Before the store's in-place navigation (\`SoftNavigation\`), which would ask the server for the whole page.
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, []);

  const shown = answer.data ?? seed.answer;
  const context = useMemo(() => ({ ...seed.context, t: storefrontText(seed.context.site.language).t }), [seed.context]);
  const list = useMemo(() => {
    if (shown.kind === "missing") return listView(context, seed.route, query, null, null);
    return listView(context, seed.route, query, shown.data, answer.isError ? "limited" : shown.notice);
  }, [answer.isError, context, query, seed.route, shown]);

  // Another page of the list starts at its top, once it is drawn; a filter or a sort keeps the reader where they are.
  const drawnPage = useRef(query.page);
  useEffect(() => {
    if (answer.isPlaceholderData || drawnPage.current === query.page) return;
    drawnPage.current = query.page;
    document.querySelector("main")?.scrollIntoView({ block: "start" });
  }, [answer.isPlaceholderData, query.page]);

  // While the next list is on its way the shown one stays, and the page says it is busy.
  const busy = answer.isFetching && answer.isPlaceholderData;
  useEffect(() => {
    document.querySelector("main")?.toggleAttribute("aria-busy", busy);
  }, [busy]);

  return (
    <div className={busy ? "opacity-60 transition-opacity" : "transition-opacity"}>
      <StorePage site={seed.context.site} page={page} base={base} catalog={{ ...shop, list }} {...extra} />
    </div>
  );
}
