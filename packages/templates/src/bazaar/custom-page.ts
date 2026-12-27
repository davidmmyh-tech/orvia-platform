import { pageCss } from "../kit/custom-page-css.ts";
import { SECTIONS, section } from "../kit/page-sections.ts";
import type { PageSection } from "../kit/template.ts";

/** How a custom page looks in Bazaar (docs/features/sites/custom-pages.md): a tinted floor, white counters on it, pictures under an arch and sections close together. */
export const BAZAAR_PAGE_CSS = pageCss(`:where(.custom-page>section){padding-block:clamp(2rem,4.5vw,3.5rem)}
:where(.custom-page) :where(h1,h2,h3,h4){font-weight:700;letter-spacing:0}
:where(.custom-page) :where(h1){font-size:clamp(2rem,4.5vw,3.25rem);line-height:1.12}
:where(.custom-page) :where(h2){font-size:clamp(1.375rem,2.5vw,1.875rem)}
:where(.custom-page) :where(.cp-soft){background:color-mix(in srgb,var(--s-ink) 5%,var(--s-bg))}
:where(.custom-page) :where(.cp-cards){gap:.75rem}
:where(.custom-page) :where(.cp-card){border:0;background:color-mix(in srgb,var(--s-main) 8%,var(--s-bg));padding:1.25rem}
:where(.custom-page) :where(.cp-soft .cp-card){background:var(--s-bg)}
:where(.custom-page) :where(.cp-strong .cp-lead){color:inherit;opacity:.85}
:where(.custom-page) :where(.cp-split img){border-start-start-radius:999px;border-start-end-radius:999px;border-end-start-radius:0;border-end-end-radius:0}
:where(.custom-page) :where(.cp-btn){font-weight:700}`);

const products = '<a class="cp-btn" href="/products">';
export const bazaarSections: PageSection[] = [
  section("opening", "Opening", "بداية", ([title, text, button]) => `<section class="cp-strong"><h1>${title}</h1><p class="cp-lead">${text}</p><p>${products}${button}</a></p></section>`, [["Say what this page offers", "قول الصفحة دي بتقدّم إيه"], ["One sentence about it.", "جملة واحدة عنها."], ["See the products", "شوف المنتجات"]]),
  SECTIONS.products,
  SECTIONS.offer,
  SECTIONS.picture_text,
  SECTIONS.points,
  SECTIONS.questions,
  SECTIONS.text,
  section("closing", "Closing", "ختام", ([title, button]) => `<section class="cp-soft cp-center"><h2>${title}</h2><p>${products}${button}</a></p></section>`, [["The rest of the store is this way", "باقي المتجر من هنا"], ["See all products", "شوف كل المنتجات"]]),
];

/** Given to the Web designer with every page it writes for a store that uses Bazaar. English: read by the model, never shown. */
export const BAZAAR_PAGE_INSTRUCTIONS = `Bazaar is a busy, orderly shop: compact sections close together, bold short titles, many products in view, the main colour in solid blocks, pictures under an arch.

Structure
- Build the page from top-level <section> elements. Each fills the width and already centres its content and spaces itself: add no outer wrapper and no padding of your own.
- 3 to 7 sections. A list of products comes second, right after the opening. Never two text sections next to each other.
- One <h1>, in the first section, under seven words. Each other section starts with an <h2>; cards use <h3>.
- No paragraph longer than two sentences.

Classes that exist (use these before writing any CSS)
- cp-lead: the larger paragraph under the main heading.
- cp-strong: a section on the main colour, for the opening or one offer, at most two on a page. cp-soft: a tinted section.
- cp-center: centred text, for a closing only.
- cp-split: two columns, a picture beside text; the picture is drawn under an arch. cp-cards with cp-card inside: 3 or 4 equal compact cards.
- cp-btn: the button (on an <a>). cp-btn cp-btn-line: the second, outlined one. One main button in a section.

Look
- Colours are only var(--s-ink), var(--s-bg), var(--s-link), var(--s-main), var(--s-on-main), var(--s-accent), var(--s-on-accent), or a color-mix of them.
- Fonts are only var(--s-font-heading) and var(--s-font-body). Corners are var(--s-radius).
- Write CSS only for a layout the classes do not cover, with logical properties (inline-start, not left).

Avoid
- Large empty areas, gradients, shadows, animation, text over a picture, long introductions.
- Prices, stock and discounts in words: place their live block instead.`;
