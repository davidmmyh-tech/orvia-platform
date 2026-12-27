import { pageCss } from "../kit/custom-page-css.ts";
import { SECTIONS, section } from "../kit/page-sections.ts";
import type { PageSection } from "../kit/template.ts";

/** How a custom page looks in Premiere (docs/features/sites/custom-pages.md): the platform's sheet, large and centred, with soft panels in place of hairlines, as its other pages are. */
export const PREMIERE_PAGE_CSS = pageCss(`:where(.custom-page>section){padding-block:clamp(2.5rem,7vw,5rem);padding-inline:max(clamp(1.25rem,4vw,2rem),calc((100% - 72rem)/2 + 2rem))}
:where(.custom-page>:not(section)){max-width:72rem}
:where(.custom-page) :where(h1,h2,h3,h4){font-weight:600;letter-spacing:-0.02em}
:where(.custom-page) :where(h1){font-size:clamp(2rem,5vw,3.5rem)}
:where(.custom-page) :where(h2){font-size:clamp(1.5rem,3vw,2.25rem)}
:where(.custom-page) :where(.cp-card){border:0;background:color-mix(in oklab,var(--s-ink) 5%,var(--s-bg));padding:1.5rem}`);

const BUTTON: [string, string] = ["Buy now", "اشتري دلوقتي"];

/** Premiere's ready sections: the product, and words that lead to it. Its buttons lead to the home page, where the product is bought: the store has no list. */
export const premiereSections: PageSection[] = [
  section("opening", "Opening", "بداية", ([title, text, button]) => `<section class="cp-soft cp-center"><h1>${title}</h1><p class="cp-lead">${text}</p><p><a class="cp-btn" href="/">${button}</a></p></section>`, [["Say what this page offers", "قول الصفحة دي بتقدّم إيه"], ["One or two sentences about it.", "جملة أو اتنين عنها."], BUTTON]),
  section("the_product", "The product", "المنتج", ([title]) => `<section><div class="cp-split"><div><h2>${title}</h2><div data-block="buy"></div></div><div data-block="product"></div></div></section>`, [["Made for you", "معمول عشانك"]]),
  SECTIONS.offer,
  SECTIONS.picture_text,
  SECTIONS.points,
  SECTIONS.questions,
  SECTIONS.text,
  section("closing", "Closing with a button", "ختام بزر", ([title, text, button]) => `<section class="cp-strong cp-center"><h2>${title}</h2><p>${text}</p><p><a class="cp-btn" href="/">${button}</a></p></section>`, [["One last word", "كلمة أخيرة"], ["Why now is a good time.", "ليه دلوقتي وقت حلو."], BUTTON]),
];

/** Given to the Web designer with every page it writes for a store that uses Premiere. English: read by the model, never shown. */
export const PREMIERE_PAGE_INSTRUCTIONS = `Premiere sells one product. Every page leads to it: the product is the hero, words are few and calm. The page is dark, a cinema's night, unless the store set a background: light text, large type, generous space, soft panels instead of outlines.

Structure
- Build the page from top-level <section> elements. Each fills the width and already centres its content and spaces itself: add no outer wrapper and no padding of your own.
- 2 to 5 sections. A product block or a buy block is in the first or the second one.
- One <h1>, in the first section, short. Each other section starts with an <h2>; cards use <h3>.
- No paragraph longer than two sentences.
- The store has no list of products: a button leads to "/" (the home page, where the product is bought) or is a buy block, never to "/products".

Classes that exist (use these before writing any CSS)
- cp-lead: the larger, softer paragraph under the main heading.
- cp-soft: a section on a quiet tint. cp-strong: a section on the main colour, at most one on a page, best as the last.
- cp-center: centred text, for an opening or a closing only.
- cp-split: two columns, a picture beside text. cp-cards with cp-card inside: 2 to 4 equal columns on soft panels.
- cp-btn: the button (on an <a>). cp-btn cp-btn-line: the second, outlined one. One main button in a section.

Look
- Colours are only var(--s-main), var(--s-on-main), var(--s-accent), var(--s-on-accent), var(--s-ink), var(--s-bg), or a color-mix of them. Text on main is on-main, text on accent is on-accent.
- Fonts are only var(--s-font-heading) and var(--s-font-body). Corners are var(--s-radius).
- Write CSS only for a layout the classes do not cover, with logical properties (inline-start, not left).

Avoid
- Shadows, gradients behind text, decorative borders, animation, text over a picture, all capitals, more than one picture beside text.
- Prices, stock and discounts in words: place their live block instead.`;
