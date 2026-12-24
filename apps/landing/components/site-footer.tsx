import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { LogoTile } from "@orvistra/brand";
import { localizeHref, type Locale } from "@orvistra/content";
import type { CopyLink, LandingCopy } from "@/copy";
import { CONTACT } from "@/lib/contact";

type SiteFooterProps = {
  copy: LandingCopy;
  locale: Locale;
};

const LINK = "no-underline hover:text-foreground";

/**
 * Every page's footer: who Orvistra is, the page's sections, the company's pages and how to reach
 * us (the address in Egypt is asked for by the payment provider's checklist), then the copyright.
 */
export function SiteFooter({ copy, locale }: SiteFooterProps) {
  const { footer } = copy;
  return (
    <footer className="border-t border-border">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.6fr_1fr_1fr_1.4fr] lg:py-14">
          <div className="col-span-2 flex flex-col gap-4 lg:col-span-1">
            <Link
              href={localizeHref("/", locale)}
              className="flex items-center gap-2.5 self-start font-display text-xl font-bold tracking-tight text-foreground no-underline"
            >
              <LogoTile size={34} decorative />
              {copy.siteName}
            </Link>
            <p className="max-w-[340px] text-[15px] leading-relaxed text-muted-foreground">{copy.hero.headline}</p>
          </div>

          <Column title={footer.headings.product} links={copy.nav} locale={locale} />
          <Column title={footer.headings.company} links={footer.links} locale={locale} />

          <div className="col-span-2 flex flex-col gap-4 lg:col-span-1">
            <h2 className="text-sm font-semibold text-foreground">{footer.headings.contact}</h2>
            {/* The email and phone are always written left to right, also on the Arabic pages; the address is in the page's language. */}
            <address className="flex flex-col gap-3 text-[15px] text-muted-foreground not-italic">
              <a href={`mailto:${CONTACT.email}`} aria-label={`${footer.email}: ${CONTACT.email}`} className={`flex items-center gap-2.5 ${LINK}`}>
                <Mail className="size-4 shrink-0" aria-hidden="true" />
                <span dir="ltr">{CONTACT.email}</span>
              </a>
              <a href={`tel:${CONTACT.phone.dialled}`} aria-label={`${footer.phone}: ${CONTACT.phone.shown}`} className={`flex items-center gap-2.5 ${LINK}`}>
                <Phone className="size-4 shrink-0" aria-hidden="true" />
                <span dir="ltr">{CONTACT.phone.shown}</span>
              </a>
              <span aria-label={`${footer.address}: ${CONTACT.address[locale]}`} className="flex items-start gap-2.5">
                <MapPin className="mt-1 size-4 shrink-0" aria-hidden="true" />
                {CONTACT.address[locale]}
              </span>
            </address>
          </div>
        </div>

        <div className="border-t border-border py-6 text-sm text-muted-foreground">{footer.copyright}</div>
      </div>
    </footer>
  );
}

function Column({ title, links, locale }: { title: string; links: CopyLink[]; locale: Locale }) {
  return (
    <nav aria-label={title} className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <ul className="flex flex-col gap-3 text-[15px] text-muted-foreground">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={localizeHref(link.href, locale)} className={LINK}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
