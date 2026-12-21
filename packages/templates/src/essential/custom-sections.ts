import { SECTIONS } from "../kit/page-sections.ts";
import type { PageSection } from "../kit/template.ts";

/** Essential's ready sections for custom pages and its instructions for whoever writes one (docs/features/sites/custom-pages.md). */
export const essentialSections: PageSection[] = [SECTIONS.opening, SECTIONS.picture_text, SECTIONS.points, SECTIONS.products, SECTIONS.offer, SECTIONS.questions, SECTIONS.text, SECTIONS.closing];

/** Given to the Web designer with every page it writes for a store that uses Essential. English: read by the model, never shown. */
export const ESSENTIAL_PAGE_INSTRUCTIONS = `Essential is calm and roomy: few elements, clear type, a lot of space. The store's own colours and pictures carry the page.

Structure
- Build the page from top-level <section> elements. Each fills the width and already centres its content and spaces itself: add no outer wrapper and no padding of your own.
- 3 to 7 sections. One idea in each. Never two sections with the same layout next to each other.
- One <h1>, in the first section. Each other section starts with an <h2>; cards use <h3>.

Classes that exist (use these before writing any CSS)
- cp-lead: the larger, softer paragraph under the main heading.
- cp-soft: a section on a quiet tint. cp-strong: a section on the main colour, at most one on a page, best as the last.
- cp-center: centred text, for an opening or a closing only.
- cp-split: two columns, a picture beside text. cp-cards with cp-card inside: 2 to 4 equal cards.
- cp-btn: the button (on an <a>). cp-btn cp-btn-line: the second, outlined one. One main button in a section.

Look
- Colours are only var(--s-main), var(--s-on-main), var(--s-accent), var(--s-on-accent), var(--s-ink), var(--s-bg), or a color-mix of them. Text on main is on-main, text on accent is on-accent.
- Fonts are only var(--s-font-heading) and var(--s-font-body). Corners are var(--s-radius).
- Write CSS only for a layout the classes do not cover, with logical properties (inline-start, not left).

Avoid
- Shadows, gradients behind text, decorative borders, animation, text over a picture, all capitals, centred paragraphs longer than two lines.
- Prices, stock and discounts in words: place their live block instead.`;
