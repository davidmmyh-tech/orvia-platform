import type { Locale } from "@orvistra/content";
import { copyFor } from "@/copy";
import { dashboardLinks } from "@/lib/dashboard";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

/**
 * Header, main and footer for one locale. Rendered once in the locale's root
 * layout, so it stays mounted while the visitor moves between pages (SPA).
 * Every page offers the other language (plan 14).
 */
export function SiteShell({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const copy = copyFor(locale);
  return (
    <>
      <SiteHeader copy={copy} locale={locale} dashboard={dashboardLinks(locale)} />
      <main>{children}</main>
      <SiteFooter copy={copy} locale={locale} />
    </>
  );
}
