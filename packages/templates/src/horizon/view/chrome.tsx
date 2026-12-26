import { CartCount } from "../../kit/motion/cart-count.tsx";
import { ContactLine } from "../../kit/business-parts.tsx";
import { POLICY_KEYS } from "../../kit/pages.ts";
import { shopLinks } from "../../kit/shop-links.ts";
import { SOCIAL_NAMES } from "../../kit/site-content.ts";
import { Container, label, type Props, sayIn } from "./parts.tsx";

const quiet = `inline-flex min-h-11 items-center whitespace-nowrap text-s-ink/70 transition-colors hover:text-s-ink aria-[current=page]:text-s-ink ${label}`;

/**
 * The line above the header, then one bar kept at the top, over the night: the store's mark and
 * name, its menu, and the search, account, cart and other language. On a phone the menu is its own
 * row that slides sideways under a finger; no script.
 */
export function Header(props: Props) {
  const { settings, facts, page, href, picture, text, alternates, catalog, menu } = props;
  const say = sayIn(props);
  const line = settings.site.announcement.show ? say(settings.site.announcement.text) : "";
  const logo = picture(facts.logo.main);
  const shop = shopLinks({ catalog, page, text });
  return (
    <>
      {line && (
        <p role="note" aria-label={text("announcement.label")} className="border-b border-s-line bg-s-bg px-4 py-2 text-center text-xs text-s-ink/80">
          {line}
        </p>
      )}
      {/* Kept at the top from a wide screen up; on a phone it scrolls away, leaving the pinned scenes the whole screen. */}
      <header className="relative z-30 border-b border-s-line bg-s-bg/80 backdrop-blur-md lg:sticky lg:top-0">
        <Container className="flex flex-wrap items-center justify-between gap-x-4 py-2 sm:gap-x-8">
          <a href={href("home")} aria-current={page === "home" ? "page" : undefined} className="flex min-h-12 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-link">
            {logo && <img src={logo.src} {...(logo.srcSet ? { srcSet: logo.srcSet, sizes: "8rem" } : {})} alt={settings.header.showName ? "" : facts.name} width={logo.width ?? undefined} height={logo.height ?? undefined} className="h-8 w-auto max-w-32 object-contain" />}
            {(settings.header.showName || !logo) && <span className="font-s-heading text-sm uppercase tracking-[0.2em] rtl:text-base rtl:tracking-normal sm:tracking-[0.3em]">{facts.name}</span>}
          </a>
          <nav aria-label={text("nav.label")} className="order-last -mx-5 w-[calc(100%+2.5rem)] overflow-x-auto px-5 [scrollbar-width:none] sm:-mx-8 sm:w-[calc(100%+4rem)] sm:px-8 lg:order-none lg:mx-0 lg:w-auto lg:px-0">
            <ul className="flex items-center gap-x-7">
              {menu.map((item) => (
                <li key={item.key}>
                  <a href={item.href} aria-current={item.current ? "page" : undefined} className={quiet}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <ul className="flex items-center gap-x-4 sm:gap-x-5">
            {shop.map((item) => (
              <li key={item.key}>
                {item.key === "cart" ? (
                  // The cart as a bag drawn in a thin line, its count a small glowing mark at its shoulder.
                  <a href={item.href} rel="nofollow" aria-current={page === "cart" ? "page" : undefined} className="group/cart relative inline-flex size-11 items-center justify-center rounded-full text-s-ink/75 transition-colors hover:text-s-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-link aria-[current=page]:text-s-link">
                    <span className="sr-only">{item.label}</span>
                    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" className="size-[1.35rem] transition-transform duration-300 group-hover/cart:-translate-y-0.5">
                      <path d="M5.5 8.5h13l-1 11.5h-11z" />
                      <path d="M9 8.5V7a3 3 0 0 1 6 0v1.5" />
                    </svg>
                    <CartCount count={catalog?.cartCount ?? null} className="absolute -end-0.5 top-0.5 inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-s-link px-1 text-[0.625rem] font-semibold leading-none tabular-nums text-s-bg shadow-[0_0_12px_color-mix(in_srgb,var(--s-link)_70%,transparent)]" />
                  </a>
                ) : (
                  <a href={item.href} rel={item.nofollow ? "nofollow" : undefined} aria-current={item.current ? "page" : undefined} className={quiet}>
                    {item.label}
                  </a>
                )}
              </li>
            ))}
            {/* The same page in the store's other language. A real link: each language has its own address. */}
            {alternates.map((other) => (
              <li key={other.language}>
                <a href={other.href} lang={other.language} hrefLang={other.language} aria-label={`${text("language.label")}: ${text(`language.${other.language}`)}`} className="inline-flex min-h-11 items-center rounded-store px-3 text-xs text-s-ink ring-1 ring-s-ink/25 transition-colors hover:bg-s-ink hover:text-s-bg">
                  {text(`language.${other.language}`)}
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </header>
    </>
  );
}

/**
 * The store's own footer, under a horizon: its name large in the middle, its line and social pages,
 * then its menu and its policies as two quiet rows. The platform's footer comes after it.
 */
export function Footer(props: Props) {
  const { settings, facts, href, text, menu } = props;
  const note = sayIn(props)(settings.footer.note);
  const link = `inline-flex min-h-10 items-center text-s-ink/65 transition-colors hover:text-s-ink ${label}`;
  return (
    <footer className="relative mt-auto overflow-hidden pt-16">
      <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(to_right,transparent,color-mix(in_srgb,var(--s-link)_70%,transparent),transparent)]" />
      <span aria-hidden className="absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_45%_100%_at_50%_0%,color-mix(in_srgb,var(--s-link)_12%,transparent),transparent)]" />
      <Container className="relative flex flex-col items-center gap-8 pb-12 text-center">
        <div className="space-y-4">
          <p className="font-s-heading text-2xl uppercase tracking-[0.34em] rtl:tracking-normal sm:text-3xl">{facts.name}</p>
          {note && <p className="mx-auto max-w-md text-sm text-pretty text-s-ink/65">{note}</p>}
          <ContactLine contact={facts.contact} language={props.language} text={text} className="flex flex-wrap justify-center gap-x-6 text-sm text-s-ink/65" item="inline-flex min-h-10 items-center" link="transition-colors hover:text-s-ink" />
        </div>
        {settings.site.social.length > 0 && (
          <nav aria-label={text("social.label")}>
            <ul className="flex flex-wrap justify-center gap-x-6">
              {settings.site.social.map((item, index) => (
                <li key={index}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-10 items-center text-s-link transition-colors hover:text-s-ink ${label}`}>
                    {SOCIAL_NAMES[item.network]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className="w-full space-y-1 border-t border-s-line pt-6">
          <nav aria-label={text("nav.label")}>
            <ul className="flex flex-wrap justify-center gap-x-7">
              {menu.map((item) => (
                <li key={item.key}>
                  <a href={item.href} className={link}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label={text("policies.label")}>
            <ul className="flex flex-wrap justify-center gap-x-7">
              {POLICY_KEYS.map((policy) => (
                <li key={policy}>
                  <a href={href(policy)} className="inline-flex min-h-10 items-center text-xs text-s-ink/45 transition-colors hover:text-s-ink">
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
