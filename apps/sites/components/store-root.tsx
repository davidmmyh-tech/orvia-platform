import { themeVars } from "@orvistra/templates";
import { views } from "@orvistra/templates/view";
import type { CSSProperties, ReactNode } from "react";
import type { Site } from "@/lib/site";
import { storefrontText } from "@/lib/storefront-text";
import { CopyLinks } from "./copy-links";
import { QueryProvider } from "./query-provider";
import { SoftNavigation } from "./soft-navigation";

/**
 * What wraps every page of a store inside its document (docs/features/sites/templates.md): the
 * store's look as variables the template's styles read, and the way past the header for a
 * keyboard. `children` is the template's page and, after it, what the platform itself puts on
 * every store. No server-only code: the preview draws it again in the browser.
 */
export function StoreRoot({ site, slug, banner, children }: { site: Site; slug: string; banner?: ReactNode; children: ReactNode }) {
  const theme = views[site.template].theme(site.settings, site.facts);
  const { t } = storefrontText(site.language);
  return (
    <div className="store-root" style={themeVars(theme) as CSSProperties} data-testid="store-root" data-store={slug}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-10 focus:rounded-store focus:bg-s-main focus:px-4 focus:py-2 focus:text-s-on-main">
        {t("storefront.skip")}
      </a>
      {banner}
      <QueryProvider>
        {children}
        <SoftNavigation />
      </QueryProvider>
      <CopyLinks copied={t("storefront.product.share.copied")} />
    </div>
  );
}
