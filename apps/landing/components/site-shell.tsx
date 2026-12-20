import { headers } from "next/headers";
import type { Locale } from "@orvistra/content";
import { copyFor } from "@/copy";
import { dashboardLinks } from "@/lib/dashboard";
import { COUNTRY_HEADER, offersLanguageSwitch, visitorRegion } from "@/lib/region";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

/**
 * Header, main and footer for one locale. Rendered once in the locale's root
 * layout, so it stays mounted while the visitor moves between pages (SPA).
 * Whether the header offers the other language depends on the visitor's country (lib/region.ts).
 */
export async function SiteShell({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const copy = copyFor(locale);
  const region = visitorRegion((await headers()).get(COUNTRY_HEADER));
  return (
    <>
      <SiteHeader copy={copy} locale={locale} dashboard={dashboardLinks(locale)} languageSwitch={offersLanguageSwitch(region, locale)} />
      <main>{children}</main>
      <SiteFooter copy={copy} locale={locale} />
    </>
  );
}
