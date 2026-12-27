import { createTranslator, storefrontMessages } from "@orvistra/i18n";
import { catalogRouteUsed, type StoreFacts, templates, usedQuery } from "@orvistra/templates";
import { afterEach, describe, expect, it } from "vitest";
import { apiListSearch, type CardData, type CatalogContext, type CatalogData, chosenVariant, isKeptList, isNarrowed, listHref, listView, NO_QUERY, type ProductData, pickView, productView, percentOff, readListQuery, shelvesView, shopView } from "./catalog-view";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";
const PHOTO = "00000000-0000-4000-8000-0000000000f2";
const facts: StoreFacts = {
  name: "Test Business 1",
  offer: null,
  logo: { main: null, dark: null },
  colors: { main: null, accent: null, background: null, text: null },
  fonts: { heading: null, body: null },
  channels: [],
  country: "EG",
  languages: ["en", "ar"],
  defaultLanguage: "en",
};
const catalog: CatalogData = {
  currency: "USD",
  minorUnits: 2,
  products: 2,
  onSale: 0,
  categories: [
    { id: A, slug: "bags", name: { en: "Bags", ar: "حقائب" }, products: 2 },
    { id: B, slug: "empty", name: { en: "Empty", ar: "" }, products: 0 },
  ],
  filters: [{ id: A, name: { en: "Material", ar: "" }, choices: [{ id: B, label: { en: "Canvas", ar: "" } }] }],
};
const context = (change: Partial<CatalogContext> = {}): CatalogContext => ({ site: { template: "essential", language: "en", facts }, base: "", cart: null, account: null, t: createTranslator(storefrontMessages, "en"), catalog, copies: false, ...change });
const arabic = (): CatalogContext => context({ site: { template: "essential", language: "ar", facts }, t: createTranslator(storefrontMessages, "ar") });
const card = (change: Partial<CardData> = {}): CardData => ({ id: A, key: "0a1b2c3d", slug: "test-bag", title: { en: "Test bag", ar: "حقيبة اختبار" }, coverFileId: PHOTO, coverAlt: { en: "", ar: "" }, price: 4950, compareAt: 6000, from: false, available: true, buyVariantId: null, ...change });
const page = (items: CardData[], pages = 1) => ({ items, total: items.length, page: 1, pages, pictureFacts: { [PHOTO]: { width: 800, height: 800, copies: { version: "v1", names: ["640.webp"] } } } });

describe("a list's address", () => {
  it("reads what a list may carry and leaves the rest out", () => {
    expect(readListQuery({})).toEqual(NO_QUERY);
    expect(readListQuery({ q: "  bag ", sort: "price_asc", page: "3", priceMin: "10", priceMax: "49.50", spec: [`${A}:${B}`, `${A}:${B}`, "junk"] })).toEqual({ q: "bag", sort: "price_asc", page: 3, priceMin: "10", priceMax: "49.5", sale: false, spec: [`${A}:${B}`] });
    expect(readListQuery({ sort: "best", page: "0", priceMin: "-1", priceMax: "1e9", spec: "x" })).toEqual(NO_QUERY);
    expect(readListQuery({ page: "2.5" }).page).toBe(1);
    expect(readListQuery({ sale: "1" }).sale).toBe(true);
    expect(readListQuery({ sale: "yes" }).sale).toBe(false);
    expect(readListQuery({ q: "a".repeat(200) }).q).toHaveLength(80);
  });

  it("is written one way, so the same list has one address", () => {
    expect(listHref("/products", NO_QUERY)).toBe("/products");
    expect(listHref("/categories/bags", { ...NO_QUERY, page: 2, sort: "newest", priceMin: "10" })).toBe("/categories/bags?sort=newest&priceMin=10&page=2");
  });

  it("asks the API with prices in whole minor units", () => {
    expect(apiListSearch({ ...NO_QUERY, priceMin: "10", priceMax: "49.5", spec: [`${A}:${B}`], page: 2 }, 2, "bags")).toBe(`?category=bags&priceMin=1000&priceMax=4950&spec=${A}%3A${B}&page=2`);
    expect(apiListSearch(NO_QUERY, 2, null)).toBe("");
    expect(apiListSearch({ ...NO_QUERY, sale: true }, 2, null)).toBe("?onSale=true");
  });

  it("keeps only a plain list's answer: never a search, a narrowed list or a far page", () => {
    expect(isKeptList(NO_QUERY)).toBe(true);
    expect(isKeptList({ ...NO_QUERY, sort: "newest", page: 20 })).toBe(true);
    for (const change of [{ q: "bag" }, { priceMin: "1" }, { priceMax: "1" }, { spec: [`${A}:${B}`] }, { page: 21 }]) expect(isKeptList({ ...NO_QUERY, ...change }), JSON.stringify(change)).toBe(false);
    expect(isNarrowed(NO_QUERY)).toBe(false);
    expect(isNarrowed({ ...NO_QUERY, page: 3 })).toBe(false);
    expect(isNarrowed({ ...NO_QUERY, sort: "newest" })).toBe(true);
  });
});

describe("what every page is handed", () => {
  it("says whether the store shows products, and the first of them with their prices written", () => {
    const shop = shopView(context(), page([card(), card({ key: "0a1b2c3e", price: null, compareAt: null })]), 1);
    expect(shop.open).toBe(true);
    expect(shop.productsHref).toBe("/products");
    expect(shop.featured).toEqual([{ href: "/products/test-bag-0a1b2c3d", title: "Test bag", picture: { src: `/media/${PHOTO}`, width: 800, height: 800 }, alt: "", price: "$49.50", compareAt: "$60", saving: "17% off", from: false, available: true, quickBuy: null }]);
    expect(shopView(context({ catalog: { ...catalog, products: 0 } }), null, 8)).toMatchObject({ open: false, featured: [] });
  });

  it("writes addresses under the language, and under the token in a preview", () => {
    expect(shopView(arabic(), page([card()]), 1)).toMatchObject({ productsHref: "/ar/products", featured: [{ href: "/ar/products/test-bag-0a1b2c3d", title: "حقيبة اختبار" }] });
    expect(shopView(context({ base: "/tok" }), page([card()]), 1).featured[0]).toMatchObject({ href: "/tok/products/test-bag-0a1b2c3d", picture: { src: `/tok/media/${PHOTO}` } });
  });

  it("names a picture's public copies only where it may", () => {
    expect(shopView(context({ copies: true }), page([card()]), 1).featured[0]!.picture!.src).toBe(`/media/${PHOTO}/v1/640.webp`);
  });

  it("shows no price for a store with no currency", () => {
    expect(shopView(context({ catalog: { ...catalog, currency: null } }), page([card()]), 1).featured[0]).toMatchObject({ price: null, compareAt: null });
  });
});

describe("what a card says and does by itself", () => {
  it("writes what is off the crossed-out price, never more than it is, in the page's own digits", () => {
    expect(percentOff(4950, 6000)).toBe(17);
    expect(percentOff(5999, 6000)).toBeNull();
    for (const [price, compareAt] of [[null, 6000], [4950, null], [6000, 6000], [7000, 6000]] as const) expect(percentOff(price, compareAt)).toBeNull();
    expect(shopView(arabic(), page([card()]), 1).featured[0]!.saving).toMatch(/^خصم .*١٧/);
  });

  it("adds a product to the cart at once, or asks its choices first, on a page that has a cart", () => {
    const quick = page([card({ buyVariantId: C }), card(), card({ available: false })]);
    expect(shopView(context({ cart: "/cart" }), quick, 3).featured.map((item) => item.quickBuy)).toEqual([
      { action: "/api/cart", next: "/cart", variantId: C, choices: "/api/product?key=0a1b2c3d&lang=en" },
      { action: "/api/cart", next: "/cart", variantId: null, choices: "/api/product?key=0a1b2c3d&lang=en" },
      null,
    ]);
    expect(shopView(context(), quick, 1).featured[0]!.quickBuy).toBeNull();
  });
});

describe("a home page's shelves", () => {
  const data = (offers: CardData[]) => ({ shelves: [{ category: "bags", items: [card()] }, { category: "empty", items: [] }, { category: "gone", items: [card()] }], offers, pictureFacts: {} });

  it("puts each category's products under its name and address, and what is on sale beside them", () => {
    const home = shelvesView(arabic(), data([card(), card({ compareAt: null })]));
    expect(home.shelves).toMatchObject([{ label: "حقائب", href: "/ar/categories/bags", items: [{ title: "حقيبة اختبار" }] }]);
    // An offer that would show no saving is left to the list.
    expect(home.offers).toMatchObject({ label: "العروض", href: "/ar/products?sale=1", items: [{ compareAt: expect.any(String) }] });
    expect(home.offers!.items).toHaveLength(1);
    expect(shelvesView(context(), data([])).offers).toBeNull();
  });
});

describe("a list page", () => {
  it("offers what is on sale as a filter, while the store has any", () => {
    const sale = context({ catalog: { ...catalog, onSale: 1 } });
    expect(listView(sale, { page: "products" }, NO_QUERY, page([card()]), null).filters[0]).toEqual({ name: "Offers", choices: [{ label: "On sale", href: "/products?sale=1", current: false }] });
    const narrowed = listView(sale, { page: "products" }, { ...NO_QUERY, sale: true }, page([card()], 2), null);
    expect(narrowed.filters[0]!.choices[0]).toMatchObject({ href: "/products", current: true });
    expect(narrowed.pages!.next).toBe("/products?sale=1&page=2");
    expect(narrowed.clear).toBe("/products");
    expect(listView(context(), { page: "products" }, NO_QUERY, page([card()]), null).filters.map((filter) => filter.name)).toEqual(["Material"]);
  });

  it("links to every way of looking at it, each from its first page", () => {
    const list = listView(context(), { page: "category", slug: "bags" }, { ...NO_QUERY, page: 2, sort: "newest" }, page([card()], 3), null);
    expect(list).toMatchObject({ kind: "category", title: "Bags", summary: "1 product", clear: "/categories/bags", searchAction: "/search" });
    // A category with nothing to show is not offered.
    expect(list.categories).toEqual([
      { label: "All products", href: "/products", current: false },
      { label: "Bags", href: "/categories/bags", current: true },
    ]);
    expect(list.sorts.map((link) => [link.href, link.current])).toEqual([
      ["/categories/bags", false],
      ["/categories/bags?sort=newest", true],
      ["/categories/bags?sort=price_asc", false],
      ["/categories/bags?sort=price_desc", false],
    ]);
    expect(list.filters).toEqual([{ name: "Material", choices: [{ label: "Canvas", href: `/categories/bags?sort=newest&spec=${A}%3A${B}`, current: false }] }]);
    expect(list.price).toEqual({ action: "/categories/bags", min: "", max: "", hidden: [{ name: "sort", value: "newest" }] });
    expect(list.pages).toEqual({ summary: "Page 2 of 3", previous: "/categories/bags?sort=newest", next: "/categories/bags?sort=newest&page=3" });
  });

  it("takes a chosen filter away with the same link", () => {
    const pair = `${A}:${B}`;
    const list = listView(context(), { page: "products" }, { ...NO_QUERY, spec: [pair] }, page([]), null);
    expect(list.filters[0]!.choices[0]).toEqual({ label: "Canvas", href: "/products", current: true });
    expect(list).toMatchObject({ title: null, summary: "0 products", pages: null, clear: "/products" });
  });

  it("says what a search found, in the page's language, and keeps its words when it is cleared", () => {
    const found = listView(arabic(), { page: "search" }, { ...NO_QUERY, q: "حقيبة", sort: "newest" }, page([card()]), null);
    expect(found).toMatchObject({ kind: "search", query: "حقيبة", summary: "نتيجة واحدة عن «حقيبة»", searchAction: "/ar/search" });
    expect(found.clear).toBe(`/ar/search?q=${encodeURIComponent("حقيبة")}`);
    expect(listView(context(), { page: "search" }, NO_QUERY, null, null).summary).toBe("Search this store’s products.");
    expect(listView(context(), { page: "search" }, { ...NO_QUERY, q: "b" }, null, "short")).toMatchObject({ notice: "short", items: [] });
  });
});

describe("a product's page", () => {
  const S = "00000000-0000-4000-8000-0000000000a1";
  const L = "00000000-0000-4000-8000-0000000000a2";
  const RED = "00000000-0000-4000-8000-0000000000b1";
  const BLUE = "00000000-0000-4000-8000-0000000000b2";
  const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Wash cold." }] }] };
  const product: ProductData = {
    id: A,
    key: "0a1b2c3d",
    slug: "test-bag",
    title: { en: "Test bag", ar: "" },
    description: { en: "A bag for tests.", ar: "" },
    categories: [{ slug: "bags", name: { en: "Bags", ar: "" } }],
    options: [
      { id: A, name: { en: "Size", ar: "" }, values: [{ id: S, label: { en: "S", ar: "" } }, { id: L, label: { en: "L", ar: "" } }] },
      { id: B, name: { en: "Colour", ar: "" }, values: [{ id: RED, label: { en: "Red", ar: "" } }, { id: BLUE, label: { en: "Blue", ar: "" } }] },
    ],
    variants: [
      { id: A, valueIds: [S, RED], price: 4950, compareAt: null, available: false, pictureFileId: null },
      { id: B, valueIds: [L, RED], price: 5500, compareAt: 6000, available: true, pictureFileId: PHOTO },
      { id: C, valueIds: [S, BLUE], price: 4950, compareAt: null, available: true, pictureFileId: null },
    ],
    pictures: [
      { fileId: A, alt: { en: "Gone", ar: "" } },
      { fileId: PHOTO, alt: { en: "", ar: "" } },
    ],
    specs: [
      { id: A, name: { en: "Material", ar: "" }, text: { en: "Canvas", ar: "" }, number: null },
      { id: B, name: { en: "Weight", ar: "" }, text: null, number: 1200 },
      { id: C, name: { en: "Empty", ar: "" }, text: null, number: null },
    ],
    sections: [
      { id: A, title: { en: "Care", ar: "" }, content: { en: doc, ar: null } },
      { id: B, title: { en: "Unreadable", ar: "" }, content: { en: { type: "doc", content: [{ type: "script" }] }, ar: null } },
    ],
    others: [card({ key: "0a1b2c3e", slug: "other" })],
    buyerFields: [{ id: S, label: { en: "Engraving", ar: "النقش" }, required: true, maxLength: 20 }],
    updatedAt: "2027-01-19T10:00:00.000Z",
    pictureFacts: { [PHOTO]: { width: 800, height: 800 } },
  };
  const ORIGIN = "https://test-store-1.stores.test";

  it("shows the variant its address names, or the first that can be bought", () => {
    expect(chosenVariant(product, null)!.id).toBe(B);
    expect(chosenVariant(product, A)!.id).toBe(A);
    expect(chosenVariant(product, "made-up")!.id).toBe(B);
    expect(chosenVariant({ ...product, variants: [] }, null)).toBeNull();
  });

  it("writes the chosen variant's price and state, with its own picture first", () => {
    const view = productView(context(), product, null, ORIGIN);
    expect(view).toMatchObject({ title: "Test bag", price: "$55", compareAt: "$60", available: true, variantId: B });
    // A file that is gone is in no answer: it is left out, and a picture nobody described is named by the product.
    expect(view.pictures).toEqual([{ picture: { src: `/media/${PHOTO}`, width: 800, height: 800 }, alt: "Test bag" }]);
    expect(productView(context(), product, A, ORIGIN)).toMatchObject({ price: "$49.50", compareAt: null, available: false, variantId: A });
  });

  it("makes each choice a link to the variant it leads to, keeping the other choices where a variant has them", () => {
    const [size, colour] = productView(context(), product, B, ORIGIN).options;
    const at = (id: string) => `/products/test-bag-0a1b2c3d?variant=${id}`;
    expect(size!.values).toEqual([
      { label: "S", href: at(A), variantId: A, chosen: false, available: false },
      { label: "L", href: at(B), variantId: B, chosen: true, available: true },
    ]);
    // Large and blue does not exist: blue leads to the variant that has it.
    expect(colour!.values).toEqual([
      { label: "Red", href: at(B), variantId: B, chosen: true, available: true },
      { label: "Blue", href: at(C), variantId: C, chosen: false, available: true },
    ]);
  });

  it("tells a card's dialog the same as the product's page, for the variant asked", () => {
    const shop = context({ cart: "/cart" });
    for (const asked of [null, A]) {
      const { title, options, price, compareAt, saving, available, buy } = productView(shop, product, asked, ORIGIN);
      expect(pickView(shop, product, asked)).toMatchObject({ title, options, price, compareAt, saving, available, buy, href: "/products/test-bag-0a1b2c3d", picture: { src: `/media/${PHOTO}` }, alt: "Test bag" });
    }
    expect(pickView(shop, product, A).buy).toBeNull();
  });

  it("states its specs and its formatted sections, leaving out what has nothing to show", () => {
    const view = productView(context(), product, null, ORIGIN);
    expect(view.specs).toEqual([
      { name: "Material", value: "Canvas" },
      { name: "Weight", value: "1,200" },
    ]);
    expect(view.sections.map((section) => section.title)).toEqual(["Care"]);
    expect(view.trail).toEqual([
      { label: "Products", href: "/products" },
      { label: "Bags", href: "/categories/bags" },
    ]);
    expect(view.others).toHaveLength(1);
  });

  it("shares the product's public address, whatever page shows it", () => {
    const view = productView(context({ base: "/tok", site: { template: "essential", language: "ar", facts } }), product, null, ORIGIN);
    expect(view.share.url).toBe(`${ORIGIN}/ar/products/test-bag-0a1b2c3d`);
    expect(decodeURIComponent(view.share.whatsapp)).toContain(`Test bag at Test Business 1 ${ORIGIN}/ar/products/test-bag-0a1b2c3d`);
    // Arabic has no text of its own here: the store's default language is shown.
    expect(view.sections).toHaveLength(1);
  });

  it("offers to add the chosen variant on a public page only, asking the product's questions", () => {
    const shop = context({ cart: "/cart" });
    expect(shopView(shop, null, 0).cartHref).toBe("/cart");
    expect(productView(shop, product, null, ORIGIN).buy).toEqual({ action: "/api/cart", next: "/cart", variantId: B, maxQuantity: 99, questions: [{ name: `answer.${S}`, label: "Engraving", required: true, maxLength: 20 }] });
    // A variant that cannot be bought, and a preview, offer nothing.
    expect(productView(shop, product, A, ORIGIN).buy).toBeNull();
    expect(productView(context(), product, null, ORIGIN).buy).toBeNull();
    expect(shopView(context(), null, 0).cartHref).toBeNull();
  });
});

/** docs/features/sites/templates.md, "What a template uses". */
describe("a template that leaves features out", () => {
  const all = templates.essential.uses;
  afterEach(() => {
    templates.essential.uses = all;
  });

  it("is handed no category, no search and no filter, and its lists keep their sort", () => {
    templates.essential.uses = { ...all, categories: false, search: false, filters: false };
    const shop = shopView(context(), page([card()]), 4);
    expect(shop.categories).toEqual([]);
    expect(shop.searchHref).toBeNull();
    const list = listView(context(), { page: "products" }, NO_QUERY, page([card()]), null);
    expect(list.categories).toEqual([]);
    expect(list.filters).toEqual([]);
    expect(list.price).toBeNull();
    expect(list.searchAction).toBeNull();
    expect(list.sorts.length).toBeGreaterThan(1);
  });

  it("drops a filter from a list's address, and knows which catalog pages it has", () => {
    templates.essential.uses = { ...all, categories: false, search: false, filters: false };
    const asked = { ...NO_QUERY, spec: [`${A}:${B}`], priceMin: "10", sale: true };
    expect(usedQuery(asked, templates.essential.uses)).toEqual(NO_QUERY);
    expect(usedQuery(asked, all)).toEqual(asked);
    for (const route of [{ page: "category", slug: "bags" }, { page: "search" }] as const) expect(catalogRouteUsed(route, templates.essential.uses)).toBe(false);
    expect(catalogRouteUsed({ page: "products" }, templates.essential.uses)).toBe(true);
  });
});
