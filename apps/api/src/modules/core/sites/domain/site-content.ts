import { readSiteContent, SITE_KEY } from "@orvistra/templates";

/**
 * A template's settings as they are stored and as they are used. What every store's site has
 * (`site`: the announcement, the social links, the policies) is kept with the store, so it stays
 * when the store changes its template; everywhere else it is one of the template's settings.
 */
export const withSite = (settings: Record<string, unknown>, siteContent: unknown): Record<string, unknown> => ({ ...settings, [SITE_KEY]: readSiteContent(siteContent) });
export const apart = (settings: Record<string, unknown>): { site: unknown; own: Record<string, unknown> } => {
  const { [SITE_KEY]: site, ...own } = settings;
  return { site, own };
};
