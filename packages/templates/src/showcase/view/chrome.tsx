import type { ReactNode } from "react";
import { ContactLine } from "../../kit/business-parts.tsx";
import { textIn } from "../../kit/localized.ts";
import { POLICY_KEYS } from "../../kit/pages.ts";
import { shopLinks } from "../../kit/shop-links.ts";
import { SOCIAL_NAMES } from "../../kit/site-content.ts";
import type { ViewProps } from "../../kit/view-types.ts";
import type { ShowcaseSettings } from "../schema.ts";

type Props = ViewProps<ShowcaseSettings>;

/** The width Showcase's pages keep. */
export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-5 sm:px-8 ${className}`}>{children}</div>;
}

const quiet = "inline-flex min-h-11 items-center text-sm text-s-muted transition hover:text-s-ink aria-[current=page]:text-s-ink aria-[current=page]:font-medium";

/** One quiet line kept at the top: the store's name, its menu, and the other language and the cart. No script: it wraps on a narrow screen. */
export function Header({ settings, facts, language, page, href, picture, text, alternates, catalog, menu }: Props) {
  const line = settings.site.announcement.show ? textIn(settings.site.announcement.text, language, facts.defaultLanguage) : "";
  const logo = picture(facts.logo.main);
  const shop = shopLinks({ catalog, page, text });
  return (
    <>
      {line && (
        <p role="note" aria-label={text("announcement.label")} className="bg-s-ink px-4 py-2 text-center text-sm text-s-bg">
          {line}
        </p>
      )}
      <header className="sticky top-0 z-20 border-b border-s-line bg-s-bg/85 backdrop-blur-md">
        <Container className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1 py-2">
          <a href={href("home")} aria-current={page === "home" ? "page" : undefined} className="flex min-h-11 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-main">
            {logo && <img src={logo.src} {...(logo.srcSet ? { srcSet: logo.srcSet, sizes: "8rem" } : {})} alt={settings.header.showName ? "" : facts.name} width={logo.width ?? undefined} height={logo.height ?? undefined} className="h-8 w-auto max-w-32 object-contain" />}
            {(settings.header.showName || !logo) && <span className="font-s-heading text-lg font-semibold tracking-tight">{facts.name}</span>}
          </a>
          <nav aria-label={text("nav.label")} className="order-last w-full sm:order-none sm:w-auto">
            <ul className="flex flex-wrap items-center gap-x-6">
              {menu.map((item) => (
                <li key={item.key}>
                  <a href={item.href} aria-current={item.current ? "page" : undefined} className={quiet}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <ul className="flex flex-wrap items-center gap-x-5">
            {/* The same page in the store's other language. A real link: each language has its own address. */}
            {alternates.map((other) => (
              <li key={other.language}>
                <a href={other.href} lang={other.language} hrefLang={other.language} aria-label={`${text("language.label")}: ${text(`language.${other.language}`)}`} className={quiet}>
                  {text(`language.${other.language}`)}
                </a>
              </li>
            ))}
            {shop.map((item) => (
              <li key={item.key}>
                <a href={item.href} rel={item.nofollow ? "nofollow" : undefined} aria-current={item.current ? "page" : undefined} className={quiet}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </header>
    </>
  );
}

/** The store's own footer: its line, its social pages and its policies. The platform's comes after it. */
export function Footer({ settings, facts, language, href, text }: Props) {
  const note = textIn(settings.footer.note, language, facts.defaultLanguage);
  const link = "inline-flex min-h-9 items-center hover:text-s-ink";
  return (
    <footer className="mt-auto border-t border-s-line">
      <Container className="flex flex-col gap-6 py-10 text-sm text-s-muted sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-sm space-y-2">
          <p className="font-s-heading text-base font-semibold text-s-ink">{facts.name}</p>
          {note && <p>{note}</p>}
          <ContactLine contact={facts.contact} language={language} text={text} className="flex flex-wrap gap-x-5" link={link} item="inline-flex min-h-9 items-center" />
        </div>
        <div className="flex flex-col gap-3 sm:items-end">
          {settings.site.social.length > 0 && (
            <nav aria-label={text("social.label")}>
              <ul className="flex flex-wrap gap-x-5">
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
            <ul className="flex flex-wrap gap-x-5">
              {POLICY_KEYS.map((policy) => (
                <li key={policy}>
                  <a href={href(policy)} className={link}>
                    {text(`policy.${policy}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </Container>
    </footer>
  );
}
