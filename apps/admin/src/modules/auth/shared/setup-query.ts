import type { components } from "@orvia/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, queryClient, unwrap } from "@/lib/api";

export type SetupStatus = components["schemas"]["SetupStatusDto"];

/**
 * localStorage key: set once this browser has seen setup done. Setup never reopens in normal use,
 * so sign-in then skips the status call for good. Only "done" is kept; open and closed can change.
 */
export const SETUP_DONE_STORAGE_KEY = "orvia-admin-setup-done";

const storage = () => (typeof window === "undefined" ? null : window.localStorage);

export function isSetupKnownDone(): boolean {
  return storage()?.getItem(SETUP_DONE_STORAGE_KEY) === "1";
}

/** Keeps "done" in the browser; forgets it when the API says otherwise (for example a reset database). */
export function rememberSetupStatus(status: SetupStatus["status"]): void {
  if (status === "done") storage()?.setItem(SETUP_DONE_STORAGE_KEY, "1");
  else storage()?.removeItem(SETUP_DONE_STORAGE_KEY);
}

/** First-time setup status: open, closed or done (docs/features/first-time-setup.md). */
export const setupQuery = queryOptions({
  queryKey: ["auth", "setup"],
  staleTime: 0,
  retry: false,
  queryFn: async ({ signal }): Promise<SetupStatus> => {
    const status = unwrap(await api.GET("/v1/auth/setup", { signal }));
    rememberSetupStatus(status.status);
    return status;
  },
});

/** Asks the API, always. Null when the API cannot answer. */
export const fetchSetupStatus = () => queryClient.fetchQuery(setupQuery).catch(() => null);

/**
 * For sign-in: does this install still need setup? Answered from the browser once setup is
 * known done, without asking the API again. False when the API cannot answer (sign-in shows why).
 */
export async function setupPending(): Promise<boolean> {
  if (isSetupKnownDone()) return false;
  const setup = await fetchSetupStatus();
  return setup !== null && setup.status !== "done";
}
