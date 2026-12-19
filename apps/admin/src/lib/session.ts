import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "./api";
import { getCurrentStaff, logout, type StaffProfile } from "./session.service";

export type { StaffProfile } from "./session.service";
export type StaffRole = components["schemas"]["StaffRole"];

/** The signed-in staff member, or null when signed out. Throws when the API cannot answer. */
export const sessionQuery = queryOptions({
  queryKey: ["session"],
  staleTime: 60_000,
  retry: false,
  queryFn: ({ signal }): Promise<StaffProfile | null> => getCurrentStaff(signal),
});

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
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}
