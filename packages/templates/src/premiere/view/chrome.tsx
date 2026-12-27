import { ContactLine } from "../../kit/business-parts.tsx";
import { textIn } from "../../kit/localized.ts";
import { POLICY_KEYS } from "../../kit/pages.ts";
import { shopLinks } from "../../kit/shop-links.ts";
import { CartCount } from "../../kit/motion/cart-count.tsx";
import { TopBar } from "../../kit/motion/top-bar.tsx";
import { SOCIAL_NAMES } from "../../kit/site-content.ts";
import type { ViewProps } from "../../kit/view-types.ts";
import type { PremiereSettings } from "../schema.ts";
import { Beam, Container } from "./parts.tsx";

type Props = ViewProps<PremiereSettings>;

/**
 * The dark a film is shown in, and what is written on it: the store's main colour deep in
 * near-black, so every store's dark is its own, with one light for the words. A film is dark
 * whatever the store's background is, so these do not follow it.
 */
export const DARK = "bg-[color-mix(in_oklab,var(--s-main)_12%,#07080c)] text-[#f3f3f5]";

const quiet = "inline-flex min-h-11 items-center text-sm opacity-75 transition hover:opacity-100 focus-visible:outline-2 focus-visible:outline-current aria-[current=page]:font-medium aria-[current=page]:opacity-100";

/**
 * One line at the top of every page, in view as the page scrolls, with nothing behind it until it
 * does (`TopBar`). Over the film on the home page it
 * takes no room of its own, so the film has the whole screen, and its words are light on a dark
 * pane whatever the store's background is, as they pass over the film and the page alike. No
 * script: a menu too long for a narrow screen wraps to a second line.
 */
export function Header({ settings, facts, language, page, href, picture, text, alternates, catalog, menu }: Props) {
  const line = settings.site.announcement.show ? textIn(settings.site.announcement.text, language, facts.defaultLanguage) : "";
  const logo = picture(facts.logo.main);
  const shop = shopLinks({ catalog, page, text });
  return (
    <>
      {line && (
        <p role="note" aria-label={text("announcement.label")} className="bg-s-main px-4 py-2 text-center text-sm text-s-on-main">
          {line}
        </p>
      )}
      <TopBar pane={page === "home" ? "bg-[#07080c]/60" : "bg-s-bg/80"} className={page === "home" ? "h-0 text-[#f3f3f5]" : ""}>
        <Container className="flex flex-wrap items-center justify-between gap-x-5 py-1.5 sm:gap-x-8">
          <a href={href("home")} aria-current={page === "home" ? "page" : undefined} className="flex min-h-11 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current">
            {logo && <img src={logo.src} {...(logo.srcSet ? { srcSet: logo.srcSet, sizes: "8rem" } : {})} alt={settings.header.showName ? "" : facts.name} width={logo.width ?? undefined} height={logo.height ?? undefined} className="h-8 w-auto max-w-32 object-contain" />}
            {(settings.header.showName || !logo) && <span className={`font-s-heading text-lg font-semibold tracking-tight ${logo ? "sr-only sm:not-sr-only" : ""}`}>{facts.name}</span>}
          </a>
          <nav aria-label={text("nav.label")} className="me-auto sm:me-0">
            <ul className="flex flex-wrap items-center gap-x-4 sm:gap-x-6">
              {menu.map((item) => (
                <li key={item.key}>
                  <a href={item.href} aria-current={item.current ? "page" : undefined} className={quiet}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <ul className="flex flex-wrap items-center gap-x-4 sm:gap-x-5">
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
                {item.key === "cart" ? (
                  // A drawn cart with how many items are in it; its word is for a screen reader.
                  <a href={item.href} rel="nofollow" aria-current={page === "cart" ? "page" : undefined} className="relative -me-2.5 inline-flex size-11 items-center justify-center opacity-80 transition hover:opacity-100 focus-visible:outline-2 focus-visible:outline-current aria-[current=page]:opacity-100">
                    <span className="sr-only">{item.label}</span>
                    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-6 rtl:-scale-x-100">
                      <path d="M2.5 4h2.6l2.4 11.2h10.4L20.5 7.5H6" />
                      <circle cx="8.6" cy="19.2" r="1.3" />
                      <circle cx="16.8" cy="19.2" r="1.3" />
                    </svg>
                    <CartCount count={catalog?.cartCount ?? null} className={`absolute end-0 top-0.5 inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full px-1 text-[0.6875rem] leading-none font-semibold tabular-nums ${page === "home" ? "bg-[#f3f3f5] text-[#0b0c10]" : "bg-s-ink text-s-bg"}`} />
                  </a>
                ) : (
                  <a href={item.href} rel={item.nofollow ? "nofollow" : undefined} aria-current={item.current ? "page" : undefined} className={quiet}>
                    {item.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Container>
      </TopBar>
    </>
  );
}

/** The store's own footer, the end of the film: its name large in the light, its line and how to reach it, its social pages and its policies. The platform's comes after it. */
export function Footer({ settings, facts, language, href, text }: Props) {
  const note = textIn(settings.footer.note, language, facts.defaultLanguage);
  const link = "inline-flex min-h-11 items-center underline-offset-8 transition hover:text-s-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";
  return (
    <footer className="relative isolate mt-auto overflow-hidden border-t border-s-line">
      <Beam />
      <Container className="flex flex-col items-center gap-8 py-20 text-center text-s-muted sm:py-28">
        <div className="space-y-4">
          <p className="font-s-heading text-4xl leading-tight font-semibold tracking-tight text-balance text-s-ink sm:text-6xl">{facts.name}</p>
          {note && <p className="mx-auto max-w-md text-lg">{note}</p>}
        </div>
        <ContactLine contact={facts.contact} language={language} text={text} className="flex flex-wrap items-center justify-center gap-x-8" link={link} item="inline-flex min-h-11 items-center" />
        {settings.site.social.length > 0 && (
          <nav aria-label={text("social.label")}>
            <ul className="flex flex-wrap justify-center gap-x-8">
              {settings.site.social.map((item, index) => (
                <li key={index}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className={`${link} text-s-ink`}>
                    {SOCIAL_NAMES[item.network]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <nav aria-label={text("policies.label")}>
          <ul className="flex flex-wrap justify-center gap-x-8 text-sm">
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
