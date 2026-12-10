import "../globals.css";
import { fontVariables } from "@/lib/fonts";
import { SiteShell } from "@/components/site-shell";
import { TopLoader } from "@/components/top-loader";
import { LocalePreference } from "@/components/locale-preference";

/**
 * Root layout for the English site, served at "/".
 * English and Arabic have separate root layouts so each static page has the
 * correct <html lang/dir>. Switching language is therefore a full page load;
 * navigation within a language stays client-side.
 */
export default function EnglishLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: browser extensions can add attributes (e.g. data-js-focus-visible)
    // to <html> before React hydrates. That is not a bug in the page.
    <html lang="en" dir="ltr" className={fontVariables} suppressHydrationWarning>
      <body className="min-h-dvh" suppressHydrationWarning>
        <LocalePreference />
        <TopLoader />
        <SiteShell locale="en">{children}</SiteShell>
      </body>
    </html>
  );
}
