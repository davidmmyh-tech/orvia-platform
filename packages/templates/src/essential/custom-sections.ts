import type { PageSection } from "../kit/template.ts";

/**
 * Essential's ready sections for custom pages and its instructions for whoever writes one
 * (docs/features/sites/custom-pages.md). A section is made of the classes of `custom-page.ts` and
 * of live blocks, with words that say what to write there; both languages have the same shape.
 */
const section = (key: string, en: string, ar: string, html: (words: string[]) => string, words: Array<[en: string, ar: string]>): PageSection => ({
  key,
  label: { en, ar },
  html: { en: html(words.map((pair) => pair[0])), ar: html(words.map((pair) => pair[1])) },
});
const HEADING: [string, string] = ["Write a short heading", "اكتب عنوانًا قصيرًا"];
const TEXT: [string, string] = ["Write one or two sentences that help a shopper decide.", "اكتب جملة أو جملتين تساعدان المتسوّق على الاختيار."];
const BUTTON: [string, string] = ["See the products", "شاهد المنتجات"];

export const essentialSections: PageSection[] = [
  section("opening", "Opening", "افتتاحية", ([title, text, button]) => `<section class="cp-soft cp-center"><h1>${title}</h1><p class="cp-lead">${text}</p><p><a class="cp-btn" href="/products">${button}</a></p></section>`, [["Say what this page offers", "قل ما تقدّمه هذه الصفحة"], TEXT, BUTTON]),
  section("picture_text", "Picture and text", "صورة ونص", ([title, text]) => `<section><div class="cp-split"><img alt=""><div><h2>${title}</h2><p>${text}</p></div></div></section>`, [HEADING, TEXT]),
  section("points", "Three points", "ثلاث نقاط", ([title, point, text]) => `<section><h2>${title}</h2><div class="cp-cards">${`<div class="cp-card"><h3>${point}</h3><p>${text}</p></div>`.repeat(3)}</div></section>`, [HEADING, ["One point", "نقطة واحدة"], ["Explain it in a sentence.", "اشرحها في جملة."]]),
  section("products", "Products with a heading", "منتجات بعنوان", ([title]) => `<section><h2>${title}</h2><div data-block="products" data-count="4"></div></section>`, [["New in the store", "جديد المتجر"]]),
  section("offer", "An offer", "عرض", ([title, text]) => `<section><div class="cp-split"><div><h2>${title}</h2><p>${text}</p><div data-block="discount"></div></div><div data-block="product"></div></div></section>`, [HEADING, TEXT]),
  section("questions", "Questions and answers", "أسئلة وأجوبة", ([title, question, answer]) => `<section><h2>${title}</h2>${`<details><summary>${question}</summary><p>${answer}</p></details>`.repeat(3)}</section>`, [["Good to know", "معلومات مفيدة"], ["Write a question shoppers ask", "اكتب سؤالًا يطرحه المتسوّقون"], ["Write the answer.", "اكتب الإجابة."]]),
  section("text", "Text", "نص", ([title, text]) => `<section><h2>${title}</h2><p>${text}</p></section>`, [HEADING, TEXT]),
  section("closing", "Closing with a button", "ختام مع زر", ([title, text, button]) => `<section class="cp-strong cp-center"><h2>${title}</h2><p>${text}</p><p><a class="cp-btn" href="/products">${button}</a></p></section>`, [HEADING, TEXT, BUTTON]),
];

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
