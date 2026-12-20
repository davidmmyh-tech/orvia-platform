import Link from "next/link";
import { localizeHref, type Locale } from "@orvistra/content";
import type { LandingCopy } from "@/copy";

type SiteFooterProps = {
  copy: LandingCopy;
  locale: Locale;
};

export function SiteFooter({ copy, locale }: SiteFooterProps) {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-7 text-sm text-muted-foreground">
        <span>{copy.footer.copyright}</span>
        <nav className="flex flex-wrap gap-6">
          {copy.footer.links.map((link) => (
            <Link
              key={link.href}
              href={localizeHref(link.href, locale)}
              className="no-underline hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
