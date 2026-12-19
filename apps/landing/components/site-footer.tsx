import Link from "next/link";
import { localizeHref, t, type LandingContent, type Locale } from "@orvistra/content";

type SiteFooterProps = {
  content: LandingContent;
  locale: Locale;
};

export function SiteFooter({ content, locale }: SiteFooterProps) {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-7 text-sm text-muted-foreground">
        <span>{t(content.footer.copyright, locale)}</span>
        <nav className="flex flex-wrap gap-6">
          {content.footer.links.map((link) => (
            <Link
              key={link.href}
              href={localizeHref(link.href, locale)}
              className="no-underline hover:text-foreground"
            >
              {t(link.label, locale)}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
