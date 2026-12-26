"use client";

import type { PackageQuote } from "@orvistra/content";
import { useEffect, useState } from "react";
import { type ChosenPlan, chosenPlanParams } from "./chosen-plan";

/** A few quick presses ask once, for the number they end on. */
const SETTLE_MS = 200;

type Answer = { asked: string; quote: PackageQuote } | { asked: string; failed: "refused" | "unreachable" };

/**
 * What the choice comes to, asked of the API through this server (app/api/quote). While a new
 * number is on its way the last total stays, marked `loading`. `refused`: it is not on sale as
 * chosen; asking again does not help.
 */
export function usePackageQuote(chosen: ChosenPlan) {
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [last, setLast] = useState<PackageQuote | null>(null);
  const query = chosenPlanParams(chosen).toString();
  const asking = `${query}#${attempt}`;

  useEffect(() => {
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/quote?${query}`, { signal: stop.signal });
        if (!response.ok) {
          setAnswer({ asked: asking, failed: response.status < 500 ? "refused" : "unreachable" });
          return;
        }
        const { data } = (await response.json()) as { data: PackageQuote };
        setAnswer({ asked: asking, quote: data });
        setLast(data);
      } catch {
        if (!stop.signal.aborted) setAnswer({ asked: asking, failed: "unreachable" });
      }
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [asking, query]);

  const settled = answer?.asked === asking;
  const failed = settled && "failed" in answer ? answer.failed : null;
  return { quote: failed ? null : last, loading: !settled, failed, retry: () => setAttempt((now) => now + 1) };
}
