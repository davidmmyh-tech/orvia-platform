import { ContactLine } from "../../kit/business-parts.tsx";
import { POLICY_KEYS } from "../../kit/pages.ts";
import { textIn } from "../../kit/localized.ts";
import { shopLinks } from "../../kit/shop-links.ts";
import { SOCIAL_NAMES } from "../../kit/site-content.ts";
import type { ViewProps } from "../../kit/view-types.ts";
import type { EssentialSettings } from "../schema.ts";
import { Container } from "./parts.tsx";

type Props = ViewProps<EssentialSettings>;
const navLink = "inline-flex min-h-11 items-center border-b-2 border-transparent text-s-muted transition hover:text-s-ink aria-[current=page]:border-s-main aria-[current=page]:text-s-ink";

/** The line above the header, when the store shows one and has written it. */
function Announcement({ settings, facts, language, text }: Props) {
  const line = settings.site.announcement.show ? textIn(settings.site.announcement.text, language, facts.defaultLanguage) : "";
  if (!line) return null;
  return (
    <p role="note" aria-label={text("announcement.label")} className="bg-s-accent px-4 py-2 text-center text-sm font-medium text-s-on-accent">
      {line}
    </p>
  );
}

/** The store's name or logo, its menu in the store's order, then the search, the account, the cart and the other language. No script: the menu wraps on a narrow screen. */
export function Header(props: Props) {
  const { settings, facts, page, href, picture, text, alternates, catalog, menu } = props;
  const shop = shopLinks({ catalog, page, text });
  const logo = picture(facts.logo.main);
  return (
    <>
    <Announcement {...props} />
    <header className="border-b border-s-line bg-s-bg">
      <Container className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-4">
        <a href={href("home")} className="flex min-h-11 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-main">
          {logo && <img src={logo.src} {...(logo.srcSet ? { srcSet: logo.srcSet, sizes: "10rem" } : {})} alt={settings.header.showName ? "" : facts.name} width={logo.width ?? undefined} height={logo.height ?? undefined} className="h-10 w-auto max-w-40 object-contain" />}
          {(settings.header.showName || !logo) && <span className="font-s-heading text-xl font-semibold tracking-tight">{facts.name}</span>}
        </a>
        <nav aria-label={text("nav.label")}>
          <ul className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm font-medium">
            {menu.map((item) => (
              <li key={item.key}>
                <a href={item.href} aria-current={item.current ? "page" : undefined} className={navLink}>
                  {item.label}
                </a>
              </li>
            ))}
            {/* The search, the shopper's account and the cart: where the store has them. */}
            {shop.map((item) => (
              <li key={item.key}>
                <a href={item.href} rel={item.nofollow ? "nofollow" : undefined} aria-current={item.current ? "page" : undefined} className={navLink}>
                  {item.label}
                </a>
              </li>
            ))}
            {/* The same page in the store's other language. A real link: each language has its own address. */}
            {alternates.map((other) => (
              <li key={other.language}>
                <a
                  href={other.href}
                  lang={other.language}
                  hrefLang={other.language}
                  aria-label={`${text("language.label")}: ${text(`language.${other.language}`)}`}
                  className="inline-flex min-h-11 items-center rounded-store border border-s-line px-3 text-s-ink transition hover:border-s-ink"
                >
                  {text(`language.${other.language}`)}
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

/** The store's own footer: its name, its line, its menu and its policies. The platform's footer comes after it, outside the template. */
export function Footer({ settings, facts, language, href, text, menu }: Props) {
  const note = textIn(settings.footer.note, language, facts.defaultLanguage);
  return (
    <footer className="mt-auto border-t border-s-line bg-s-soft">
      <Container className="grid gap-8 py-10 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="space-y-2">
          <p className="font-s-heading text-lg font-semibold">{facts.name}</p>
          {note && <p className="max-w-sm text-sm text-s-muted">{note}</p>}
          <ContactLine contact={facts.contact} language={language} text={text} className="space-y-0.5 pt-1 text-sm text-s-muted" link="inline-flex min-h-9 items-center hover:text-s-ink hover:underline" />
          {settings.site.social.length > 0 && (
            <nav aria-label={text("social.label")} className="pt-2">
              <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {settings.site.social.map((link, index) => (
                  <li key={index}>
                    <a href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center font-medium text-s-ink underline underline-offset-4 hover:text-s-link">
                      {SOCIAL_NAMES[link.network]}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
        <nav aria-label={text("nav.label")}>
          <ul className="space-y-1 text-sm">
            {menu.map((item) => (
              <li key={item.key}>
                <a href={item.href} className="inline-flex min-h-9 items-center text-s-muted hover:text-s-ink hover:underline">
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={text("policies.label")}>
          <ul className="space-y-1 text-sm">
            {POLICY_KEYS.map((policy) => (
              <li key={policy}>
                <a href={href(policy)} className="inline-flex min-h-9 items-center text-s-muted hover:text-s-ink hover:underline">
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
