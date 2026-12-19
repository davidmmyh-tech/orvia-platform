import type { Locale } from "@orvistra/content";
import { getLandingContent } from "@/lib/content";
import { dashboardLinks } from "@/lib/dashboard";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

/**
 * Header, main and footer for one locale. Rendered once in the locale's root
 * layout, so it stays mounted while the visitor moves between pages (SPA).
 */
export async function SiteShell({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const content = await getLandingContent(locale);
  return (
    <>
      <SiteHeader content={content} locale={locale} dashboard={dashboardLinks(locale)} />
      <main>{children}</main>
      <SiteFooter content={content} locale={locale} />
    </>
  );
}
