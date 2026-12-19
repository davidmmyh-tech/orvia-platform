import type { components } from "@orvistra/api-client";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./api";

/** The customer-facing feature flags: on or off (`flags_get`). */
export type Flags = components["schemas"]["FlagStatesDto"];
export type FlagName = keyof Flags;

export const flagsQuery = queryOptions({
  queryKey: ["flags"],
  queryFn: async ({ signal }) => unwrap(await api.GET("/v1/flags", { signal })),
  // A switch shows within a minute, or at once on the next page load.
  staleTime: 60_000,
});

/**
 * Whether a feature is on, to hide or disable what is off before anyone asks. While the flags
 * load it says on: the API refuses on its own, so nothing is lost by showing a button a moment
 * too long.
 */
export function useFlag(name: FlagName): boolean {
  const flags = useQuery(flagsQuery);
  return flags.data?.[name] ?? true;
}
