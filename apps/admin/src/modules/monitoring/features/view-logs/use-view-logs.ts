import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { LogLevel } from "../../shared/monitoring.service";
import { LIVE_REFRESH_MS, logsQuery } from "../../shared/monitoring-queries";
import { LOAD_AHEAD_PX, LOG_DEFAULTS, MAX_LINES, mergePages, PAGE_SIZE, SEARCH_DELAY_MS } from "./view-logs.schema";

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * The recent log lines, a page at a time: the level and the search go to the API, older pages load
 * as the end of the list comes into view. Live (off at first) refreshes the loaded pages every 5 s.
 */
export function useViewLogs() {
  const [level, setLevel] = useState<LogLevel>(LOG_DEFAULTS.level);
  const [search, setSearch] = useState<string>(LOG_DEFAULTS.search);
  const [live, setLive] = useState<boolean>(LOG_DEFAULTS.live);
  // Set by the click itself: a refresh that answers in milliseconds would otherwise never show as busy.
  const [refreshing, setRefreshing] = useState(false);
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set());
  const q = useDebouncedValue(search.trim(), SEARCH_DELAY_MS);

  const query = useInfiniteQuery({
    ...logsQuery({ level, q, limit: PAGE_SIZE }),
    refetchInterval: live ? LIVE_REFRESH_MS : false,
    placeholderData: keepPreviousData,
  });
  const entries = useMemo(() => mergePages(query.data?.pages ?? []), [query.data]);

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  const atLimit = entries.length >= MAX_LINES;
  const canLoadOlder = hasNextPage && !atLimit;
  const loadOlder = useCallback(() => {
    if (canLoadOlder && !isFetchingNextPage) void fetchNextPage();
  }, [canLoadOlder, isFetchingNextPage, fetchNextPage]);

  // Watch the end of the list: load the next page before it scrolls into view.
  const loadOlderRef = useRef(loadOlder);
  useLayoutEffect(() => {
    loadOlderRef.current = loadOlder;
  }, [loadOlder]);
  const observer = useRef<IntersectionObserver | null>(null);
  const endRef = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!element || typeof IntersectionObserver === "undefined") return;
    observer.current = new IntersectionObserver(
      (records) => {
        if (records.some((record) => record.isIntersecting)) loadOlderRef.current();
      },
      { rootMargin: `0px 0px ${LOAD_AHEAD_PX}px 0px` },
    );
    observer.current.observe(element);
  }, []);

  const toggle = useCallback(
    (id: string) =>
      setOpenIds((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );

  return {
    level,
    setLevel,
    search,
    setSearch,
    /** The search the shown lines answer (search waits for typing to pause). */
    searchedFor: q,
    live,
    setLive,
    entries,
    isPending: query.isPending,
    /** The previous lines stay at reduced opacity while a new level or search loads. */
    isRefreshing: query.isPlaceholderData,
    error: query.error,
    refreshing,
    refresh: async () => {
      setRefreshing(true);
      try {
        await query.refetch();
      } finally {
        setRefreshing(false);
      }
    },
    hasOlder: canLoadOlder,
    /** Older lines exist, but the list is as long as it gets. */
    atLimit: atLimit && query.hasNextPage,
    isLoadingOlder: query.isFetchingNextPage,
    loadOlder,
    endRef,
    openIds,
    toggle,
  };
}
