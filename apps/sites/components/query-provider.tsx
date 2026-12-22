"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";

/**
 * Where a store's page keeps what it asked its own host (TanStack Query): one per visit, made in
 * the browser, so nothing one shopper asked is ever handed to another. A list answered a moment
 * ago is shown again at once; one older than `STALE_MS` is shown while it is asked again.
 */
const STALE_MS = 30_000;

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: STALE_MS, retry: 1, refetchOnWindowFocus: false } } }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
