/**
 * The signed-in session in the dashboard: the `me` read every page uses, signing out, where to go
 * after sign-in, and the workspace opened last.
 */
import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "./api";
import { getMe, logout, type Me } from "./session.service";

export type { Me } from "./session.service";

/** The signed-in user, or null when signed out. Throws when the API cannot answer. */
export const meQuery = queryOptions({
  queryKey: ["me"],
  staleTime: 60_000,
  retry: false,
  queryFn: ({ signal }): Promise<Me | null> => getMe(signal),
});

/**
 * A session just started (sign-in, email link): drop the cached "who am I", often the signed-out
 * answer, so the next page asks the API. Invalidating is not enough: route guards read the cache
 * with ensureQueryData, which does not refetch stale data.
 */
export function forgetMe(): void {
  queryClient.removeQueries({ queryKey: meQuery.queryKey });
}

/** Ends the session on the API and forgets everything cached for this person. */
export async function signOut(): Promise<void> {
  try {
    await logout();
  } finally {
    queryClient.clear();
  }
}

/** Only same-app paths: never another site after sign-in. */
export function safeRedirect(value: unknown): string {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.startsWith("/\\")
    ? value
    : "/";
}

const LAST_WORKSPACE_KEY = "orvistra-last-workspace";

/** The workspace `/` opens: the last one opened, if the user can still open it, else the first. */
export function homeWorkspace(me: Me): string | null {
  const last = window.localStorage.getItem(LAST_WORKSPACE_KEY);
  return me.workspaces.find((w) => w.id === last)?.id ?? me.workspaces[0]?.id ?? null;
}

export function rememberWorkspace(workspaceId: string): void {
  window.localStorage.setItem(LAST_WORKSPACE_KEY, workspaceId);
}
