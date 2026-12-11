import type { components } from "@orvia/api-client";
import { queryOptions } from "@tanstack/react-query";
import { ApiError, api, queryClient, unwrap } from "./api";

export type StaffProfile = components["schemas"]["StaffProfileDto"];
export type StaffRole = components["schemas"]["StaffRole"];

/** The signed-in staff member, or null when signed out. Throws when the API cannot answer. */
export const sessionQuery = queryOptions({
  queryKey: ["session"],
  staleTime: 60_000,
  retry: false,
  queryFn: async ({ signal }): Promise<StaffProfile | null> => {
    try {
      return unwrap(await api.GET("/v1/auth/staff/me", { signal }));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

/** Ends the session on the API and forgets everything cached for this person. */
export async function signOut(): Promise<void> {
  try {
    await api.POST("/v1/auth/staff/logout");
  } finally {
    queryClient.clear();
  }
}

/** Only same-app paths: never another site after sign-in. */
export function safeRedirect(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}
