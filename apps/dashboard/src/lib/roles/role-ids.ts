import type { components } from "@orvistra/api-client";

/**
 * The team's roles in the API's order (`ROLE_IDS` in the API's `core/team/domain/roles.ts`), for
 * the screens shown before sign-in, which cannot ask the API. Signed in, a page shows the roles
 * the API answers.
 */
export const ROLE_IDS = ["strategist", "copywriter", "social", "designer", "product", "store", "web"] as const satisfies readonly components["schemas"]["RoleId"][];
