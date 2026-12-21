import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultSettings, isTemplateKey, type Language, LANGUAGES, PAGE_KEYS, pagePath, POLICY_KEYS, readSettings, type ShownPage, type StoreFacts, type TemplateDefinition, type TemplateKey, templates } from "./index.ts";
import { list, LOGO, PHOTO, product, shop } from "./test-catalog.ts";
import { STORE_TEXT_KEYS, type TemplateView, type ViewProps, views } from "./view.ts";

/**
 * What every template owes a store, whatever it looks like (docs/features/sites/templates.md, "The
 * template model"): adding one to the registry runs all of this over it.
 */
const facts: StoreFacts = {
  name: "Test Business 1",
  offer: "Hand-made test goods for people who test.",
  logo: { main: LOGO, dark: null },
  colors: { main: "#0A7F5B", accent: null, background: null, text: null },
  fonts: { heading: null, body: null },
  channels: [{ channel: "instagram", handle: "https://www.instagram.com/test-business-1" }],
  country: "EG",
  languages: ["en", "ar"],
  defaultLanguage: "en",
};
type Props = ViewProps<unknown>;
const CATALOG_PAGES = ["products", "category", "search", "product"] as const;
const PAGES: ShownPage[] = [...PAGE_KEYS, ...CATALOG_PAGES, "custom", "notFound"];
const other: Record<Language, Language> = { en: "ar", ar: "en" };

/** What a page is handed that a visitor could meet: the catalog's part it needs, or a custom page. */
function handed(page: ShownPage): Pick<Props, "catalog" | "custom"> {
  const catalog = { ...shop, cartHref: "/cart" };
  if (page === "custom") return { catalog, custom: { title: "Winter", tree: [{ tag: "h1", children: ["Winter"] }], css: "", language: "en", blocks: {} } };
  if (page === "product") return { catalog: { ...catalog, product }, custom: null };
  if (page === "products" || page === "category" || page === "search") return { catalog: { ...catalog, list: { ...list, kind: page } }, custom: null };
  return { catalog, custom: null };
}

describe.each(Object.keys(templates).filter(isTemplateKey))("template %s", (key: TemplateKey) => {
  const template = templates[key] as unknown as TemplateDefinition<unknown>;
  const view = views[key] as TemplateView<unknown>;
  const read = (settings: object) => readSettings(template, settings, template.version)!;
  const render = (page: ShownPage, change: Partial<Props> = {}): string => {
    const language = change.language ?? "en";
    return renderToStaticMarkup(
      <view.Page
        settings={defaultSettings(template)}
        facts={facts}
        language={language}
        page={page}
        {...handed(page)}
        menu={[{ label: "Winter sale", href: "/pages/winter-sale", current: page === "custom" }]}
        address={(path) => path}
        alternates={[{ language: other[language], href: `/${other[language]}` }]}
        href={(to) => (typeof to === "string" ? pagePath(to) : to.kind === "page" ? pagePath(to.page) : to.url)}
        picture={(id) => (id === LOGO || id === PHOTO ? { src: `/media/${id}`, width: 1200, height: 900 } : null)}
        text={(word) => `[${word}]`}
        {...change}
      />,
    );
  };

  it("is known by its own key, and says in both languages what it is called and whom it suits", () => {
    expect(template.key).toBe(key);
    for (const language of LANGUAGES) {
      expect(template.name[language]).not.toBe("");
      expect(template.summary[language]).not.toBe("");
    }
  });

  it.each(PAGES)("draws %s in both languages, in one main part, with one main heading, between the store's header and footer", (page) => {
    for (const language of LANGUAGES) {
      const html = render(page, { language });
      expect(html.match(/<h1/g), language).toHaveLength(1);
      expect(html.match(/<main id="main"/g), language).toHaveLength(1);
      expect(html).toMatch(/<header.*<main.*<\/main>.*<footer/s);
      // The page draws the store's own words and the platform's, and nothing of its own: no script, no style written in.
      // (A custom page brings the style sheet the API checked.)
      expect(html).not.toMatch(page === "custom" ? /<script|javascript:/ : /<script|javascript:|\sstyle=/);
      // Every word asked for by key is one the platform has.
      for (const [, word] of html.matchAll(/\[([a-z]+\.[A-Za-z.]+)\]/g)) expect(STORE_TEXT_KEYS).toContain(word);
    }
  });

  it("leads from every page to the home, about and contact pages, the policies, the products, the cart, the menu's pages and the other language", () => {
    for (const page of PAGES) {
      const html = render(page);
      for (const path of ["/", "/about", "/contact", ...POLICY_KEYS.map((policy) => pagePath(policy)), "/products", "/cart", "/pages/winter-sale"]) expect(html, `${page}: ${path}`).toContain(`href="${path}"`);
      expect(html, page).toMatch(/<a href="\/ar" lang="ar" hrefLang="ar"/);
    }
  });

  it("is a complete home page from the store's facts alone, with products or without", () => {
    const html = render("home");
    expect(html).toContain("Test Business 1</h1>");
    expect(html).toContain("Hand-made test goods for people who test.");
    expect(html).toContain("Test bag");
    const none = render("home", { catalog: null, facts: { ...facts, logo: { main: null, dark: null }, channels: [] } });
    expect(none).toContain("Test Business 1</h1>");
    expect(none).not.toContain("<img");
    expect(none).toContain('href="/contact"');
  });

  it("shows the site content every store has: the line above the header, the social pages and the policies", () => {
    const settings = read({ site: { announcement: { show: true, text: { en: "Free delivery" } }, social: [{ network: "tiktok", url: "https://www.tiktok.com/@test-business-1" }], policies: { returns: { en: "Within 14 days." } } } });
    const html = render("returns", { settings });
    expect(html.indexOf("Free delivery")).toBeGreaterThan(-1);
    expect(html.indexOf("Free delivery")).toBeLessThan(html.indexOf("<header"));
    expect(html).toContain('href="https://www.tiktok.com/@test-business-1" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain("Within 14 days.");
    expect(render("returns")).toContain("[policy.empty]");
    expect(render("contact")).toContain('href="https://www.instagram.com/test-business-1"');
  });

  it("sells: a product's choices, the form that adds it to the cart, and why nothing can be bought", () => {
    const buy = { action: "/api/cart", next: "/cart", variantId: "v1", maxQuantity: 99, questions: [{ name: "answer.f1", label: "Engraving", required: true, maxLength: 20 }] };
    const html = render("product", { catalog: { ...shop, product: { ...product, buy } } });
    expect(html).toMatch(/<form [^>]*action="\/api\/cart" method="post"/);
    for (const name of ["variantId", "next", "answer.f1", "quantity"]) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('href="/products/test-bag-0a1b2c3d?variant=v1"');
    expect(html).toContain("$49.50");
    expect(html).toContain("A bag for tests.");
    expect(html).toContain("Canvas");
    expect(html).toContain("Cold water");
    expect(html).toContain("[product.others]");
    expect(html).toContain('data-copy="https://test-store.example/products/test-bag-0a1b2c3d"');
    expect(render("product")).toContain("[product.addToCart.soon]");
  });

  it("finds: the search, the categories, the sorts, the filters, the price and the pages of a list, and why it is empty", () => {
    const html = render("category");
    for (const part of ['action="/search"', 'name="q"', 'href="/products"', 'href="/categories/bags?sort=newest"', 'href="/categories/bags?spec=a%3Ab"', 'name="priceMin"', 'name="priceMax"', '<input type="hidden" name="sort" value="newest"/>', 'href="/categories/bags?page=2"', "1 product"]) expect(html).toContain(part);
    expect(render("search", { catalog: { ...shop, list: { ...list, kind: "search", items: [], notice: "short" } } })).toContain("[search.short]");
  });

  it("styles every class its own ready sections and the platform's use, so a page keeps its layout in any template", () => {
    const { css, sections } = template.customPage;
    expect(sections.length).toBeGreaterThan(3);
    expect(new Set(sections.map((section) => section.key)).size).toBe(sections.length);
    const everyClass = new Set(Object.values(templates).flatMap(({ customPage }) => customPage.sections.flatMap(({ html }) => LANGUAGES.flatMap((language) => [...html[language].matchAll(/class="([^"]+)"/g)].flatMap(([, names]) => names!.split(" "))))));
    for (const name of everyClass) expect(css, name).toContain(`.${name}`);
    for (const section of sections) for (const language of LANGUAGES) {
      expect(section.label[language], section.key).not.toBe("");
      expect(section.html[language], section.key).toMatch(/^<section/);
    }
    for (const name of ["cp-lead", "cp-soft", "cp-strong", "cp-split", "cp-cards", "cp-btn"]) expect(template.customPage.instructions).toContain(name);
  });
});
