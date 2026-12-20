import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { shoppersQuery } from "../../shared/orders-queries";

/** The shoppers list's data, found by words. No markup. */
const SEARCH_DELAY_MS = 300;

export function useShoppers(workspaceId: string) {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const shoppers = useInfiniteQuery({ ...shoppersQuery(workspaceId, q), placeholderData: (previous) => previous });
  const first = shoppers.data?.pages[0];
  return { shoppers, items: shoppers.data?.pages.flatMap((page) => page.items) ?? [], currency: first?.currency ?? null, minorUnits: first?.minorUnits ?? 2, typed, setTyped, narrowed: q !== "", clear: () => setTyped("") };
}
