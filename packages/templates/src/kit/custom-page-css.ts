/**
 * How a custom page looks before it has a style of its own (docs/features/sites/custom-pages.md):
 * type, spacing and buttons in the store's colours and fonts. The `cp-` classes are the
 * platform's: every template has them all, so a page keeps its layout when its store changes
 * template.
 */

/** Around a live block on a page: what is in it is drawn by the template, and the page's type and links are not for it. */
export const LIVE_BLOCK = "cp-live";

/**
 * A template's sheet for custom pages: the platform's rules, then its own. In the `components`
 * layer, over the reset every page starts with (which has a weight of its own) and under the
 * template's classes; with no weight (`:where`), so the page's own rules always win.
 */
export const pageCss = (own = ""): string =>
  `@layer components{\n${[BASE_PAGE_RULES, own].filter(Boolean).join("\n").replace(/^(:where\(\.custom-page\) [^{]+)\{/gm, `$1:where(:not(.${LIVE_BLOCK} *)){`)}\n}`;

const BASE_PAGE_RULES = `:where(.custom-page){font-family:var(--s-font-body);color:var(--s-ink);background:var(--s-bg);line-height:1.6}
:where(.custom-page>section){padding-block:clamp(3rem,7vw,5rem);padding-inline:max(clamp(1.25rem,4vw,2rem),calc((100% - 72rem)/2 + 2rem))}
:where(.custom-page>:not(section)){max-width:72rem;margin-inline:auto;padding-inline:clamp(1.25rem,4vw,2rem)}
:where(.custom-page>section>p,.custom-page>section>div.cp-live)+:where(div.cp-live){margin-block-start:1.5rem}
:where(.custom-page) :where(h1,h2,h3,h4){font-family:var(--s-font-heading);font-weight:600;line-height:1.2;letter-spacing:-0.01em;text-wrap:balance}
:where(.custom-page) :where(h1){font-size:clamp(2.25rem,5vw,3.5rem)}
:where(.custom-page) :where(h2){font-size:clamp(1.75rem,3.5vw,2.25rem)}
:where(.custom-page) :where(h3){font-size:1.25rem}
:where(.custom-page) :where(h4){font-size:1.0625rem}
:where(.custom-page) :where(h1,h2,h3,h4)+:where(p,ul,ol,div){margin-block-start:.75rem}
:where(.custom-page) :where(p)+:where(p,ul,ol){margin-block-start:1rem}
:where(.custom-page) :where(ul){list-style:disc;padding-inline-start:1.25rem}
:where(.custom-page) :where(ol){list-style:decimal;padding-inline-start:1.25rem}
:where(.custom-page) :where(a){color:var(--s-link);text-decoration:underline;text-underline-offset:4px}
:where(.custom-page) :where(a:focus-visible,summary:focus-visible){outline:2px solid var(--s-main);outline-offset:2px}
:where(.custom-page) :where(img){display:block;max-width:100%;height:auto;border-radius:var(--s-radius)}
:where(.custom-page) :where(hr){border:0;border-block-start:1px solid color-mix(in srgb,var(--s-ink) 14%,var(--s-bg));margin-block:2rem}
:where(.custom-page) :where(blockquote){font-family:var(--s-font-heading);font-size:1.375rem;border-inline-start:3px solid var(--s-main);padding-inline-start:1.25rem}
:where(.custom-page) :where(table){width:100%;border-collapse:collapse}
:where(.custom-page) :where(th,td){border-block-end:1px solid color-mix(in srgb,var(--s-ink) 14%,var(--s-bg));padding:.75rem;text-align:start}
:where(.custom-page) :where(details){border-block-end:1px solid color-mix(in srgb,var(--s-ink) 14%,var(--s-bg));padding-block:1rem}
:where(.custom-page) :where(summary){cursor:pointer;font-weight:600}
:where(.custom-page) :where(.cp-lead){font-size:1.125rem;color:color-mix(in srgb,var(--s-ink) 70%,var(--s-bg))}
:where(.custom-page) :where(.cp-soft){background:color-mix(in srgb,var(--s-ink) 5%,var(--s-bg))}
:where(.custom-page) :where(.cp-strong){background:var(--s-main);color:var(--s-on-main)}
:where(.custom-page) :where(.cp-center){text-align:center}
:where(.custom-page) :where(.cp-split){display:grid;gap:2.5rem;align-items:center;grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr))}
:where(.custom-page) :where(.cp-cards){display:grid;gap:1.5rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
:where(.custom-page) :where(.cp-card){border:1px solid color-mix(in srgb,var(--s-ink) 14%,var(--s-bg));border-radius:var(--s-radius);padding:1.5rem}
:where(.custom-page) :where(.cp-btn){display:inline-flex;align-items:center;justify-content:center;min-height:2.75rem;padding:.625rem 1.5rem;border-radius:var(--s-radius);background:var(--s-main);color:var(--s-on-main);font-size:.875rem;font-weight:600;text-decoration:none}
:where(.custom-page) :where(.cp-btn:hover){opacity:.9}
:where(.custom-page) :where(.cp-btn-line){background:transparent;color:inherit;border:1px solid currentcolor}
:where(.custom-page) :where(.cp-strong .cp-btn:not(.cp-btn-line)){background:var(--s-on-main);color:var(--s-main)}`;
