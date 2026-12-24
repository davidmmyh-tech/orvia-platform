import Link from "next/link";
import { localizeHref, type Locale } from "@orvistra/content";
import type { LandingCopy } from "@/copy";
import { CONTACT } from "@/lib/contact";

type SiteFooterProps = {
  copy: LandingCopy;
  locale: Locale;
};

export function SiteFooter({ copy, locale }: SiteFooterProps) {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-7 text-sm text-muted-foreground">
        <span>{copy.footer.copyright}</span>
        {/* The email and phone are always written left to right, also on the Arabic pages; the address is in the page's language. */}
        <address className="flex flex-wrap gap-x-6 gap-y-2 not-italic">
          <a href={`mailto:${CONTACT.email}`} aria-label={`${copy.footer.email}: ${CONTACT.email}`} dir="ltr" className="no-underline hover:text-foreground">
            {CONTACT.email}
          </a>
          <a href={`tel:${CONTACT.phone.dialled}`} aria-label={`${copy.footer.phone}: ${CONTACT.phone.shown}`} dir="ltr" className="no-underline hover:text-foreground">
            {CONTACT.phone.shown}
          </a>
          <span aria-label={`${copy.footer.address}: ${CONTACT.address[locale]}`}>{CONTACT.address[locale]}</span>
        </address>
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
