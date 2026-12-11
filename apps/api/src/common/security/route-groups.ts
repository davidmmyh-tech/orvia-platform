/**
 * Which guard owns a request, by path. Staff routes live under /v1/admin; every other route
 * that is not @Public() needs a customer session. Together the two guards deny by default.
 */
export const ADMIN_PATH_PREFIX = "/v1/admin/";

export const pathOf = (url: string | undefined): string => (url ?? "").split("?")[0]!;

export const isAdminPath = (url: string | undefined): boolean => pathOf(url).startsWith(ADMIN_PATH_PREFIX);

/** Customer routes (dashboard only): `/v1/auth/*` and `/v1/me*`; `/v1/workspaces/*` and `/v1/accounts/*` come in parts B and C. */
const CUSTOMER_PREFIXES = ["/v1/auth/", "/v1/me/", "/v1/workspaces/", "/v1/accounts/"];
export const isCustomerPath = (url: string | undefined): boolean => {
  const path = pathOf(url);
  return path === "/v1/me" || CUSTOMER_PREFIXES.some((prefix) => path.startsWith(prefix));
};
