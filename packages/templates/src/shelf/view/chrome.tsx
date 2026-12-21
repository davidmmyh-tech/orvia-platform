import type { ReactNode } from "react";
import { textIn } from "../../kit/localized.ts";
import { POLICY_KEYS } from "../../kit/pages.ts";
import { SOCIAL_NAMES } from "../../kit/site-content.ts";
import type { ViewProps } from "../../kit/view-types.ts";
import type { ShelfSettings } from "../schema.ts";

type Props = ViewProps<ShelfSettings>;

/** The width Shelf's pages keep: wider than most, the products use it. */
export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-5 sm:px-8 ${className}`}>{children}</div>;
}

const quiet = "inline-flex min-h-11 items-center text-sm text-s-muted underline-offset-8 transition hover:text-s-ink hover:underline aria-[current=page]:text-s-ink aria-[current=page]:underline";

/** The store's name in the middle, what a visitor does around it, and one line of pages with the products first. No script: it wraps on a narrow screen. */
export function Header({ settings, facts, language, page, href, picture, text, alternates, catalog, menu }: Props) {
  const line = settings.site.announcement.show ? textIn(settings.site.announcement.text, language, facts.defaultLanguage) : "";
  const inCatalog = page === "products" || page === "category" || page === "product" || page === "search";
  const logo = picture(facts.logo.main);
  const pages = [
    ...(catalog?.open ? [{ label: text("nav.products"), href: catalog.productsHref, current: inCatalog }] : []),
    ...menu,
    { label: text("nav.about"), href: href("about"), current: page === "about" },
    { label: text("nav.contact"), href: href("contact"), current: page === "contact" },
  ];
  return (
    <>
      {line && (
        <p role="note" aria-label={text("announcement.label")} className="bg-s-accent px-4 py-2 text-center text-sm font-medium text-s-on-accent">
          {line}
        </p>
      )}
      <header className="border-b border-s-line bg-s-bg">
        <Container className="pt-5 pb-2">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <ul className="flex flex-wrap gap-x-4">
              {/* The same page in the store's other language. A real link: each language has its own address. */}
              {alternates.map((other) => (
                <li key={other.language}>
                  <a href={other.href} lang={other.language} hrefLang={other.language} aria-label={`${text("language.label")}: ${text(`language.${other.language}`)}`} className={quiet}>
                    {text(`language.${other.language}`)}
                  </a>
                </li>
              ))}
            </ul>
            <a href={href("home")} aria-current={page === "home" ? "page" : undefined} className="flex min-h-11 flex-col items-center justify-center gap-1.5 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-main">
              {logo && <img src={logo.src} {...(logo.srcSet ? { srcSet: logo.srcSet, sizes: "12rem" } : {})} alt={settings.header.showName ? "" : facts.name} width={logo.width ?? undefined} height={logo.height ?? undefined} className="h-12 w-auto max-w-48 object-contain" />}
              {(settings.header.showName || !logo) && <span className="font-s-heading text-2xl font-medium text-balance">{facts.name}</span>}
            </a>
            <div className="flex justify-end">
              {catalog?.cartHref && (
                <a href={catalog.cartHref} rel="nofollow" className={quiet}>
                  {text("nav.cart")}
                </a>
              )}
            </div>
          </div>
          <nav aria-label={text("nav.label")}>
            <ul className="flex flex-wrap items-center justify-center gap-x-7">
              {pages.map((item) => (
                <li key={item.href}>
                  <a href={item.href} aria-current={item.current ? "page" : undefined} className={quiet}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </Container>
      </header>
    </>
  );
}

/** The store's own footer, in the middle: its line, its social pages and its policies. The platform's comes after it. */
export function Footer({ settings, facts, language, href, text }: Props) {
  const note = textIn(settings.footer.note, language, facts.defaultLanguage);
  const link = "inline-flex min-h-9 items-center hover:text-s-ink hover:underline";
  return (
    <footer className="mt-auto border-t border-s-line">
      <Container className="flex flex-col items-center gap-3 py-8 text-center text-sm text-s-muted">
        {note && <p className="max-w-md text-s-ink">{note}</p>}
        {settings.site.social.length > 0 && (
          <nav aria-label={text("social.label")}>
            <ul className="flex flex-wrap justify-center gap-x-6">
              {settings.site.social.map((item, index) => (
                <li key={index}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className={`${link} font-medium text-s-ink`}>
                    {SOCIAL_NAMES[item.network]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <nav aria-label={text("policies.label")}>
          <ul className="flex flex-wrap justify-center gap-x-6">
            {POLICY_KEYS.map((policy) => (
              <li key={policy}>
                <a href={href(policy)} className={link}>
                  {text(`policy.${policy}`)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </Container>
    </footer>
  );
}
