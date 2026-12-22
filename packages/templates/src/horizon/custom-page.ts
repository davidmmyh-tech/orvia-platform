import { pageCss } from "../kit/custom-page-css.ts";
import { SECTIONS, section } from "../kit/page-sections.ts";
import type { PageSection } from "../kit/template.ts";

/**
 * How a custom page looks in Horizon (docs/features/sites/custom-pages.md): the platform's sheet
 * on the store's night, with Horizon's own type (titles in widely spaced capitals where the
 * language has capitals), hairlines in place of boxes, and the light button its pages use.
 */
export const HORIZON_PAGE_CSS = pageCss(`:where(.custom-page>section){padding-block:clamp(3.5rem,9vw,7rem)}
:where(.custom-page) :where(h1,h2,h3,h4){font-weight:400;letter-spacing:.02em}
:where(.custom-page) :where(h1,h2):where(:not(:lang(ar))){text-transform:uppercase;letter-spacing:.12em}
:where(.custom-page) :where(h1){font-size:clamp(2.25rem,6vw,4.5rem);line-height:1.05}
:where(.custom-page) :where(h2){font-size:clamp(1.5rem,3.5vw,2.5rem)}
:where(.custom-page) :where(.cp-lead){font-size:clamp(1.125rem,1.6vw,1.375rem)}
:where(.custom-page) :where(.cp-soft){background:color-mix(in srgb,var(--s-ink) 4%,var(--s-bg))}
:where(.custom-page) :where(.cp-strong){background:radial-gradient(120% 90% at 50% 120%,color-mix(in srgb,var(--s-link) 35%,var(--s-bg)),var(--s-bg) 70%);color:var(--s-ink)}
:where(.custom-page) :where(.cp-card){border:0;border-block-start:1px solid color-mix(in srgb,var(--s-ink) 22%,var(--s-bg));border-radius:0;padding-inline:0}
:where(.custom-page) :where(.cp-btn){background:var(--s-ink);color:var(--s-bg);text-transform:uppercase;letter-spacing:.14em;font-size:.75rem}
:where(.custom-page) :where(.cp-btn:lang(ar)){letter-spacing:0}
:where(.custom-page) :where(.cp-btn-line){background:transparent;color:var(--s-ink);border:1px solid color-mix(in srgb,var(--s-ink) 35%,var(--s-bg))}
:where(.custom-page) :where(.cp-strong .cp-btn:not(.cp-btn-line)){background:var(--s-ink);color:var(--s-bg)}
:where(.custom-page) :where(img){border-radius:var(--s-radius)}`);

/** Horizon's ready sections: an opening and a closing in its own look, then the platform's. */
export const horizonSections: PageSection[] = [
  section("opening", "Opening", "بداية", ([title, text, button]) => `<section class="cp-center"><h1>${title}</h1><p class="cp-lead">${text}</p><p><a class="cp-btn" href="/products">${button}</a></p></section>`, [["Say what this page offers", "قول الصفحة دي بتقدّم إيه"], ["One or two sentences about it.", "جملة أو اتنين عنها."], ["See the collection", "شوف المجموعة"]]),
  SECTIONS.picture_text,
  SECTIONS.points,
  SECTIONS.products,
  SECTIONS.offer,
  SECTIONS.questions,
  SECTIONS.text,
  section("closing", "Closing over a horizon", "ختام على الأفق", ([title, text, button]) => `<section class="cp-strong cp-center"><h2>${title}</h2><p>${text}</p><p><a class="cp-btn" href="/products">${button}</a></p></section>`, [["One last word", "كلمة أخيرة"], ["Why now is a good time.", "ليه دلوقتي وقت حلو."], ["See the collection", "شوف المجموعة"]]),
];

/** Given to the Web designer with every page it writes for a store that uses Horizon. English: read by the model, never shown. */
export const HORIZON_PAGE_INSTRUCTIONS = `Horizon is a night: a dark background, light text, few words, large titles in widely spaced capitals, a lot of space, hairlines instead of boxes. Pictures carry the mood.

Structure
- Build the page from top-level <section> elements. Each fills the width and already centres its content and spaces itself: add no outer wrapper and no padding of your own.
- 3 to 6 sections. One idea in each. Never two sections with the same layout next to each other.
- One <h1>, in the first section, short (one to five words). Each other section starts with an <h2>; cards use <h3>.
- No paragraph longer than three sentences.

Classes that exist (use these before writing any CSS)
- cp-lead: the larger, softer paragraph under the main heading.
- cp-soft: a section a shade lighter than the night. cp-strong: a section over the glow of a horizon, at most one on a page, best as the last.
- cp-center: centred text, for an opening or a closing only.
- cp-split: two columns, a picture beside text. cp-cards with cp-card inside: 2 to 4 equal columns under a hairline.
- cp-btn: the button (on an <a>), light on the night. cp-btn cp-btn-line: the second, outlined one. One main button in a section.

Look
- Colours are only var(--s-ink), var(--s-bg), var(--s-link), var(--s-main), var(--s-on-main), var(--s-accent), var(--s-on-accent), or a color-mix of them. Text is var(--s-ink) on var(--s-bg); var(--s-link) for a small accent.
- Fonts are only var(--s-font-heading) and var(--s-font-body). Corners are var(--s-radius).
- Write CSS only for a layout the classes do not cover, with logical properties (inline-start, not left).

Avoid
- White or light backgrounds, shadows, bright gradients, decorative borders, animation, text over a picture, centred paragraphs longer than two lines.
- Prices, stock and discounts in words: place their live block instead.`;
