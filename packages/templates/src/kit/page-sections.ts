import type { PageSection } from "./template.ts";

/**
 * The ready sections of a custom page (docs/features/sites/custom-pages.md), made of the `cp-`
 * classes and of live blocks, with words that say what to write there; both languages have the
 * same shape. A template offers those that suit it, in its own order, and may write more.
 */
export const section = (key: string, en: string, ar: string, html: (words: string[]) => string, words: Array<[en: string, ar: string]>): PageSection => ({
  key,
  label: { en, ar },
  html: { en: html(words.map((pair) => pair[0])), ar: html(words.map((pair) => pair[1])) },
});
export const HEADING: [string, string] = ["Write a short heading", "اكتب عنوان قصير"];
export const TEXT: [string, string] = ["Write one or two sentences that help a shopper decide.", "اكتب جملة أو جملتين يساعدوا المتسوق يختار."];
export const BUTTON: [string, string] = ["See the products", "شوف المنتجات"];

export const SECTIONS = {
  opening: section("opening", "Opening", "بداية", ([title, text, button]) => `<section class="cp-soft cp-center"><h1>${title}</h1><p class="cp-lead">${text}</p><p><a class="cp-btn" href="/products">${button}</a></p></section>`, [["Say what this page offers", "قول الصفحة دي بتقدّم إيه"], TEXT, BUTTON]),
  picture_text: section("picture_text", "Picture and text", "صورة ونص", ([title, text]) => `<section><div class="cp-split"><img alt=""><div><h2>${title}</h2><p>${text}</p></div></div></section>`, [HEADING, TEXT]),
  points: section("points", "Three points", "3 نقط", ([title, point, text]) => `<section><h2>${title}</h2><div class="cp-cards">${`<div class="cp-card"><h3>${point}</h3><p>${text}</p></div>`.repeat(3)}</div></section>`, [HEADING, ["One point", "نقطة واحدة"], ["Explain it in a sentence.", "اشرحها في جملة."]]),
  products: section("products", "Products with a heading", "منتجات بعنوان", ([title]) => `<section><h2>${title}</h2><div data-block="products" data-count="4"></div></section>`, [["New in the store", "الجديد في المتجر"]]),
  offer: section("offer", "An offer", "عرض", ([title, text]) => `<section><div class="cp-split"><div><h2>${title}</h2><p>${text}</p><div data-block="discount"></div></div><div data-block="product"></div></div></section>`, [HEADING, TEXT]),
  questions: section("questions", "Questions and answers", "أسئلة وإجابات", ([title, question, answer]) => `<section><h2>${title}</h2>${`<details><summary>${question}</summary><p>${answer}</p></details>`.repeat(3)}</section>`, [["Good to know", "حاجات تهمك تعرفها"], ["Write a question shoppers ask", "اكتب سؤال المتسوقين بيسألوه"], ["Write the answer.", "اكتب الإجابة."]]),
  text: section("text", "Text", "نص", ([title, text]) => `<section><h2>${title}</h2><p>${text}</p></section>`, [HEADING, TEXT]),
  closing: section("closing", "Closing with a button", "ختام بزر", ([title, text, button]) => `<section class="cp-strong cp-center"><h2>${title}</h2><p>${text}</p><p><a class="cp-btn" href="/products">${button}</a></p></section>`, [HEADING, TEXT, BUTTON]),
} satisfies Record<string, PageSection>;
