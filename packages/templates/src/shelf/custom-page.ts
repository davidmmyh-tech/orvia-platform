import { pageCss } from "../kit/custom-page-css.ts";
import { SECTIONS, section } from "../kit/page-sections.ts";
import type { PageSection } from "../kit/template.ts";

/** How a custom page looks in Shelf (docs/features/sites/custom-pages.md): the platform's sheet, tighter and lighter, as its other pages are. */
export const SHELF_PAGE_CSS = pageCss(`:where(.custom-page>section){padding-block:clamp(2rem,5vw,3.25rem);padding-inline:max(clamp(1.25rem,4vw,2rem),calc((100% - 80rem)/2 + 2rem))}
:where(.custom-page>:not(section)){max-width:80rem}
:where(.custom-page) :where(h1,h2,h3,h4){font-weight:500}
:where(.custom-page) :where(h1){font-size:clamp(1.75rem,3.5vw,2.5rem)}
:where(.custom-page) :where(h2){font-size:clamp(1.375rem,2.5vw,1.75rem)}
:where(.custom-page) :where(.cp-card){border:0;border-block-start:1px solid var(--s-ink);border-radius:0;padding-inline:0}`);

/** Shelf's ready sections: products first, few words. */
export const shelfSections: PageSection[] = [
  section("collection", "Many products", "منتجات كتير", ([title]) => `<section><h1>${title}</h1><div data-block="products" data-count="8"></div></section>`, [["Name this collection", "سمّي المجموعة دي"]]),
  SECTIONS.products,
  SECTIONS.opening,
  SECTIONS.offer,
  SECTIONS.picture_text,
  SECTIONS.points,
  SECTIONS.questions,
  SECTIONS.text,
  SECTIONS.closing,
];

/** Given to the Web designer with every page it writes for a store that uses Shelf. English: read by the model, never shown. */
export const SHELF_PAGE_INSTRUCTIONS = `Shelf puts the products first: they are the page, and words only lead to them. Quiet type, tight spacing, hairlines instead of boxes.

Structure
- Build the page from top-level <section> elements. Each fills the width and already centres its content and spaces itself: add no outer wrapper and no padding of your own.
- 2 to 5 sections. A products block or a product block is in the first or the second one.
- One <h1>, in the first section, short. Each other section starts with an <h2>; cards use <h3>.
- No paragraph longer than two sentences.

Classes that exist (use these before writing any CSS)
- cp-lead: the larger, softer paragraph under the main heading.
- cp-soft: a section on a quiet tint. cp-strong: a section on the main colour, at most one on a page, best as the last.
- cp-center: centred text, for an opening or a closing only.
- cp-split: two columns, a picture beside text. cp-cards with cp-card inside: 2 to 4 equal columns under a hairline.
- cp-btn: the button (on an <a>). cp-btn cp-btn-line: the second, outlined one. One main button in a section.

Look
- Colours are only var(--s-main), var(--s-on-main), var(--s-accent), var(--s-on-accent), var(--s-ink), var(--s-bg), or a color-mix of them. Text on main is on-main, text on accent is on-accent.
- Fonts are only var(--s-font-heading) and var(--s-font-body). Corners are var(--s-radius).
- Write CSS only for a layout the classes do not cover, with logical properties (inline-start, not left).

Avoid
- Shadows, gradients behind text, decorative borders, animation, text over a picture, all capitals, more than one picture beside text.
- Prices, stock and discounts in words: place their live block instead.`;
