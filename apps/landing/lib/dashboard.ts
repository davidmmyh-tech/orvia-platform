import type { Locale } from "@orvistra/content";

export type DashboardLinks = { signIn: string; signUp: string };

/**
 * The dashboard's sign-in and sign-up addresses, opened in the visitor's language (`?lang=`).
 * From DASHBOARD_URL, read per request; locally it falls back to the Vite dev server.
 * Null in production without it: the header then keeps its button on the page's #start section.
 */
export function dashboardLinks(locale: Locale): DashboardLinks | null {
  const base =
    process.env.DASHBOARD_URL ??
    (process.env.NODE_ENV === "production" ? undefined : "http://localhost:5173");
  if (!base) return null;
  const link = (path: string) => {
    const url = new URL(path, base);
    url.searchParams.set("lang", locale);
    return url.toString();
  };
  return { signIn: link("/sign-in"), signUp: link("/sign-up") };
}
