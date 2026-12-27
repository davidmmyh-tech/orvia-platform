import type { ReactElement } from "react";
import { ContactLine } from "../../kit/business-parts.tsx";
import { textIn } from "../../kit/localized.ts";
import { CartCount } from "../../kit/motion/cart-count.tsx";
import { POLICY_KEYS } from "../../kit/pages.ts";
import { type ShopLinkKey, shopLinks } from "../../kit/shop-links.ts";
import { SOCIAL_NAMES } from "../../kit/site-content.ts";
import { Container, type Props } from "./parts.tsx";

const icon = { "aria-hidden": true, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
type IconKey = Exclude<ShopLinkKey, "search">;
const ICONS: Record<IconKey, ReactElement> = {
  account: (
    <svg {...icon} className="size-6">
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.8 20c.7-3.9 3.4-6 7.2-6s6.5 2.1 7.2 6" />
    </svg>
  ),
  cart: (
    <svg {...icon} className="size-6 rtl:-scale-x-100">
      <path d="M2.5 4h2.6l2.4 11.2h10.4L20.5 7.5H6" />
      <circle cx="8.6" cy="19.2" r="1.3" />
      <circle cx="16.8" cy="19.2" r="1.3" />
    </svg>
  ),
};
const onMain = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-on-main";

/** The search, on every page: a plain form that asks for the search page. */
function Search({ catalog, text }: Pick<Props, "catalog" | "text">) {
  if (!catalog?.open || !catalog.searchHref) return <span className="order-3 flex-1 lg:order-2" />;
  const query = catalog.list?.kind === "search" ? catalog.list.query : "";
  return (
    <form key={query} action={catalog.searchHref} method="get" role="search" className="order-3 flex min-w-0 flex-1 items-center rounded-store bg-s-bg text-s-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-s-on-main lg:order-2">
      <label className="min-w-0 flex-1">
        <span className="sr-only">{text("search.label")}</span>
        <input type="search" name="q" defaultValue={query} placeholder={text("search.label")} maxLength={80} className="h-11 w-full bg-transparent ps-4 placeholder:text-s-muted focus:outline-none" />
      </label>
      <button type="submit" aria-label={text("search.submit")} className="m-1 inline-flex size-9 shrink-0 items-center justify-center rounded-store bg-s-main text-s-on-main transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-s-main">
        <svg {...icon} strokeWidth={2.2} className="size-5">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </svg>
      </button>
    </form>
  );
}

/**
 * The store's sign, on its main colour: the name, the search and the cart stay at the top of the
 * screen as the page scrolls (on a phone the line with the search and the cart alone, which is
 * what a shopper reaches for), and the store's categories and pages are a line under it that goes
 * on past the edge. No script: the line scrolls by itself.
 */
export function Header(props: Props) {
  const { settings, facts, language, page, href, picture, text, alternates, catalog, menu } = props;
  const line = settings.site.announcement.show ? textIn(settings.site.announcement.text, language, facts.defaultLanguage) : "";
  const logo = picture(facts.logo.main);
  const shop = shopLinks({ catalog, page, text });
  const shopLink = (key: IconKey, className: string) => {
    const item = shop.find((found) => found.key === key);
    if (!item) return null;
    return (
      <a href={item.href} rel="nofollow" aria-current={page === key ? "page" : undefined} className={`relative inline-flex size-11 shrink-0 items-center justify-center rounded-store transition hover:bg-s-on-main/15 aria-[current=page]:bg-s-on-main/15 ${onMain} ${className}`}>
        <span className="sr-only">{item.label}</span>
        {ICONS[key]}
        {key === "cart" && <CartCount count={catalog?.cartCount ?? null} className="absolute end-0 top-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-s-accent px-1 text-xs leading-none font-bold text-s-on-accent tabular-nums" />}
      </a>
    );
  };
  // The first is the whole store, which the menu has. A list knows which category it is; the header is handed none as current.
  const categories = (catalog?.categories ?? []).slice(1);
  const here = catalog?.list?.categories.find((item) => item.current)?.href;
  const under = "inline-flex min-h-11 items-center px-3 whitespace-nowrap transition hover:text-s-link focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-s-main aria-[current=page]:font-bold aria-[current=page]:text-s-link";
  return (
    <>
      {line && (
        <p role="note" aria-label={text("announcement.label")} className="bg-s-accent px-4 py-2 text-center text-sm font-medium text-s-on-accent">
          {line}
        </p>
      )}
      {/* `contents`: the sign stays for the whole page, not for its header alone. */}
      <header className="contents">
        <div className="sticky -top-14 z-30 bg-s-main text-s-on-main lg:top-0">
          <Container className="flex flex-wrap items-center gap-x-2 pb-2 lg:flex-nowrap lg:gap-x-5 lg:py-3">
            <a href={href("home")} aria-current={page === "home" ? "page" : undefined} className={`order-1 flex h-14 min-w-0 items-center gap-2.5 lg:h-11 ${onMain}`}>
              {/* On a plate of the page's background: a logo is drawn for that, never for the main colour. */}
              {logo && (
                <span className="inline-flex h-10 shrink-0 items-center rounded-store bg-s-bg p-1">
                  <img src={logo.src} {...(logo.srcSet ? { srcSet: logo.srcSet, sizes: "8rem" } : {})} alt={settings.header.showName ? "" : facts.name} width={logo.width ?? undefined} height={logo.height ?? undefined} className="h-8 w-auto max-w-28 object-contain" />
                </span>
              )}
              {(settings.header.showName || !logo) && <span className="truncate font-s-heading text-xl font-bold">{facts.name}</span>}
            </a>
            <div className="order-2 ms-auto flex shrink-0 items-center lg:order-3 lg:ms-0">
              {/* The same page in the store's other language. A real link: each language has its own address. */}
              {alternates.map((other) => (
                <a key={other.language} href={other.href} lang={other.language} hrefLang={other.language} aria-label={`${text("language.label")}: ${text(`language.${other.language}`)}`} className={`inline-flex min-h-11 items-center rounded-store px-3 text-sm font-medium transition hover:bg-s-on-main/15 ${onMain}`}>
                  {text(`language.${other.language}`)}
                </a>
              ))}
              {shopLink("account", "")}
            </div>
            {/* On a phone the search and the cart are a line of their own: the one that stays. */}
            <span aria-hidden className="order-2 basis-full lg:hidden" />
            <Search catalog={catalog} text={text} />
            {shopLink("cart", "order-4")}
          </Container>
        </div>
        <nav aria-label={text("nav.label")} className="border-b border-s-line bg-s-bg text-sm">
          <Container>
            <ul className="-mx-3 flex items-center overflow-x-auto [scrollbar-width:none]">
              {categories.map((item) => (
                <li key={item.href}>
                  <a href={item.href} aria-current={item.current || item.href === here ? "page" : undefined} className={`${under} font-medium`}>
                    {item.label}
                  </a>
                </li>
              ))}
              {menu.map((item, index) => (
                <li key={item.key} className={index === 0 && categories.length > 0 ? "ms-auto" : ""}>
                  <a href={item.href} aria-current={item.current ? "page" : undefined} className={`${under} text-s-muted`}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </Container>
        </nav>
      </header>
    </>
  );
}

/** The store's own footer, its directory: how to reach it, every category, its pages and its policies. The platform's comes after it. */
export function Footer({ settings, facts, language, page, href, text, catalog, menu }: Props) {
  const note = textIn(settings.footer.note, language, facts.defaultLanguage);
  const categories = (catalog?.categories ?? []).slice(1);
  const search = shopLinks({ catalog, page, text }).filter((item) => item.key === "search");
  const link = "inline-flex min-h-9 items-center opacity-85 underline-offset-4 transition hover:underline hover:opacity-100 focus-visible:outline-2 focus-visible:outline-s-on-main";
  const heading = "mb-2 font-s-heading text-base font-bold";
  return (
    <footer className="mt-auto bg-s-main text-sm text-s-on-main">
      <Container className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.6fr_1.4fr_1fr_1fr]">
        <div className="col-span-2 space-y-3 lg:col-span-1">
          <p className="font-s-heading text-2xl font-bold">{facts.name}</p>
          {note && <p className="max-w-sm opacity-85">{note}</p>}
          <ContactLine contact={facts.contact} language={language} text={text} className="space-y-0.5" link={link} item="opacity-85" />
          {settings.site.social.length > 0 && (
            <nav aria-label={text("social.label")}>
              <ul className="flex flex-wrap gap-x-5">
                {settings.site.social.map((item, index) => (
                  <li key={index}>
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className={`${link} font-bold`}>
                      {SOCIAL_NAMES[item.network]}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
        {categories.length > 0 && (
          <nav aria-label={text("catalog.categories")} className="col-span-2 lg:col-span-1">
            <p className={heading}>{text("catalog.categories")}</p>
            <ul className="columns-2 gap-x-6">
              {categories.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className={link}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <nav aria-label={text("nav.label")}>
          <p className={heading}>{facts.name}</p>
          <ul>
            {[...menu, ...search].map((item) => (
              <li key={item.key}>
                <a href={item.href} className={link}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={text("policies.label")}>
          <p className={heading}>{text("policies.label")}</p>
          <ul>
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
