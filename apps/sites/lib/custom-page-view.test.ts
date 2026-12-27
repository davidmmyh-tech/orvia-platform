import { createTranslator, storefrontMessages } from "@orvistra/i18n";
import type { Language, PageNode, StoreFacts } from "@orvistra/templates";
import { describe, expect, it } from "vitest";
import type { CardData, CatalogContext } from "./catalog-view";
import { type CustomPageData, customPageView } from "./custom-page-view";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const facts: StoreFacts = { name: "Test Business 1", offer: null, logo: { main: null, dark: null }, colors: { main: null, accent: null, background: null, text: null }, fonts: { heading: null, body: null }, channels: [], country: "EG", languages: ["en", "ar"], defaultLanguage: "en" };
const context = (language: Language = "en"): CatalogContext => ({ site: { template: "essential", language, facts }, base: "", cart: null, account: null, t: createTranslator(storefrontMessages, language), catalog: { currency: "EGP", minorUnits: 2, products: 1, onSale: 0, categories: [], filters: [] }, copies: false });
const card: CardData = { id: A, key: "0a1b2c3d", slug: "test-bag", title: { en: "Test bag", ar: "حقيبة" }, coverFileId: null, coverAlt: { en: "", ar: "" }, price: 4950, compareAt: null, from: false, available: true, buyVariantId: null };
const page = (tree: PageNode[], more: Partial<CustomPageData> = {}): CustomPageData => ({
  slug: "winter", title: { en: "Winter", ar: "الشتاء" }, inMenu: false, listed: true, updatedAt: "2026-12-20T10:00:00.000Z", description: { en: "", ar: "" }, bodies: { en: { tree, css: "" }, ar: null }, products: [], lists: [], discounts: [], chatPhone: null, pictureFacts: {}, ...more,
});
const views = (tree: PageNode[], more: Partial<CustomPageData> = {}, language: Language = "en") => Object.values(customPageView(context(language), page(tree, more)).blocks);

/** docs/features/sites/custom-pages.md */
describe("a custom page's view", () => {
  it("shows a product, its button and a list as the store sells them now, wherever they are in the page", () => {
    const tree: PageNode[] = [{ tag: "section", children: [{ block: "product", product: A }, { tag: "div", children: [{ block: "buy", product: A }] }] }, { block: "products", category: B, count: 4 }];
    expect(views(tree, { products: [card], lists: [{ category: B, count: 4, items: [card] }] })).toMatchObject([
      { block: "product", card: { title: "Test bag", href: "/products/test-bag-0a1b2c3d", price: expect.stringContaining("49.50") } },
      { block: "buy", href: "/products/test-bag-0a1b2c3d", available: true },
      { block: "products", items: [{ title: "Test bag" }] },
    ]);
  });

  it("draws nothing for a product or a list the store does not show, or a chat with no number", () => {
    expect(views([{ block: "product", product: A }, { block: "products", category: null, count: 4 }, { block: "chat" }, { block: "discount", discount: B }], { lists: [{ category: null, count: 4, items: [] }] })).toEqual([]);
  });

  it("says a discount in words: what is off, how, from how much, and that it is over", () => {
    const discount = { id: B, code: "WINTER10", name: { en: "", ar: "" }, valueKind: "percent" as const, value: 10, minimumSubtotal: 50000, state: "active" as const, endsAt: null };
    expect(views([{ block: "discount", discount: B }], { discounts: [discount] })).toEqual([{ block: "discount", title: "10% off", code: "WINTER10", state: "active", lines: ["Enter the code in your cart", expect.stringMatching(/^On orders from EGP\s500$/)] }]);
    expect(views([{ block: "discount", discount: B }], { discounts: [{ ...discount, code: null, name: { en: "Winter sale", ar: "" }, valueKind: "fixed", value: 2500, minimumSubtotal: null, state: "over" }] })).toMatchObject([{ title: "Winter sale", state: "over", lines: [expect.stringMatching(/^EGP\s25 off$/), "Taken off in your cart, with no code"] }]);
  });

  it("plays one of the store's own videos from the store, and draws nothing for one the workspace no longer has", () => {
    const facts = { width: 720, height: 1280, durationMs: 10_000, poster: { width: 270, height: 480 } };
    expect(views([{ block: "video", file: A }, { block: "video", file: B }], { videoFacts: { [A]: facts } })).toEqual([
      { block: "video", video: { src: `/media/${A}/video`, poster: { src: `/media/${A}`, width: 270, height: 480 }, width: 720, height: 1280 } },
    ]);
    expect(views([{ block: "video", file: A }], { videoFacts: { [A]: { ...facts, copies: { version: "v1", names: ["270.webp", "video.mp4"] } } } })).toMatchObject([{ video: { src: `/media/${A}/v1/video.mp4` } }]);
    // An API that does not say what its videos are.
    expect(views([{ block: "video", file: A }])).toEqual([]);
  });

  it("loads a video from its host's own player only, and writes to the store's number", () => {
    expect(views([{ block: "video", host: "youtube", video: "abcDEF12345" }, { block: "video", host: "vimeo", video: "123456" }, { block: "chat" }], { chatPhone: "+201000000001" })).toEqual([
      { block: "video", src: "https://www.youtube-nocookie.com/embed/abcDEF12345" },
      { block: "video", src: "https://player.vimeo.com/video/123456?dnt=1" },
      { block: "chat", href: `https://wa.me/201000000001?text=${encodeURIComponent("Hello Test Business 1, I am asking about Winter.")}` },
    ]);
  });

  it("shows a page written in one language in both, marked as the language it is in", () => {
    const view = customPageView(context("ar"), page(["Words"], { products: [card] }));
    expect(view).toMatchObject({ title: "الشتاء", language: "en", tree: ["Words"] });
    const both = page(["Words"]);
    expect(customPageView(context("ar"), { ...both, bodies: { ...both.bodies, ar: { tree: ["كلمات"], css: "" } } })).toMatchObject({ language: "ar", tree: ["كلمات"] });
  });
});
