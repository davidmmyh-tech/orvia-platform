import "../globals.css";
import { fontVariables } from "@/lib/fonts";
import { SiteShell } from "@/components/site-shell";
import { TopLoader } from "@/components/top-loader";

/** Root layout for the Arabic site, served under "/ar". See the English layout for why it is separate. */
export default function ArabicLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: browser extensions can add attributes (e.g. data-js-focus-visible)
    // to <html> before React hydrates. That is not a bug in the page.
    <html lang="ar" dir="rtl" className={fontVariables} suppressHydrationWarning>
      <body className="min-h-dvh" suppressHydrationWarning>
        <TopLoader />
        <SiteShell locale="ar">{children}</SiteShell>
      </body>
    </html>
  );
}
