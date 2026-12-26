import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultSettings, type Language, PAGE_KEYS, type PageKey, pagePath, readSettings, type StoreFacts, templates } from "../../index.ts";
import { type CatalogView, type CustomPageView, type StoreTextKey, type ViewProps, views } from "../../view.ts";
import { card, list, LOGO, PHOTO, product, shop } from "../../test-catalog.ts";
import type { EssentialSettings } from "../schema.ts";

const facts: StoreFacts = {
  name: "Test Business 1",
  offer: "Hand-made test goods for people who test.",
  logo: { main: null, dark: null },
  colors: { main: "#0A7F5B", accent: null, background: null, text: null },
  fonts: { heading: null, body: null },
  channels: [],
  country: "EG",
  languages: ["en"],
  defaultLanguage: "en",
};

function render(page: ViewProps<EssentialSettings>["page"], change: { catalog?: CatalogView; custom?: CustomPageView; menu?: ViewProps<EssentialSettings>["menu"]; settings?: unknown; facts?: Partial<StoreFacts>; language?: Language; files?: string[]; videos?: string[]; alternates?: ViewProps<EssentialSettings>["alternates"] } = {}): string {
  const settings = change.settings ? readSettings(templates.essential, change.settings, 1)! : defaultSettings(templates.essential);
  const files = new Set(change.files ?? []);
  const props: ViewProps<EssentialSettings> = {
    settings,
    facts: { ...facts, ...change.facts },
    language: change.language ?? "en",
    page,
    catalog: change.catalog ?? null,
    custom: change.custom ?? null,
    // The menu as the platform hands it, in the store's own order.
    menu: change.menu ?? (["home", "about", "contact"] as const).map((key) => ({ key, label: `[nav.${key}]`, href: key === "home" ? "/" : `/${key}`, current: page === key })),
    address: (path) => path,
    alternates: change.alternates ?? [],
    href: (to) => (typeof to === "string" ? pagePath(to) : to.kind === "page" ? pagePath(to.page) : to.url),
    picture: (id) => (id && files.has(id) ? { src: `/media/${id}`, width: 1200, height: 900 } : null),
    model: () => null,
    video: (id) => (id && (change.videos ?? []).includes(id) ? { src: `/media/${id}/video`, poster: { src: `/media/${id}`, width: 480, height: 270 }, width: 1280, height: 720 } : null),
    text: (key: StoreTextKey) => `[${key}]`,
  };
  return renderToStaticMarkup(<views.essential.Page {...props} />);
}

describe("Essential", () => {
  it("has one main heading on every page, the store's own \"not found\" included", () => {
    for (const page of [...PAGE_KEYS, "notFound"] as const) expect(render(page).match(/<h1/g), page).toHaveLength(1);
  });

  it("is a complete home page from the store's facts alone", () => {
    const html = render("home");
    expect(html).toContain('<h1 class="font-s-heading');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain(">Test Business 1</h1>");
    expect(html).toContain("Hand-made test goods for people who test.");
    expect(html).toContain("Why choose us");
    expect(html).toContain("Made with care");
    expect(html).toContain('href="/contact"');
    expect(html).toContain('aria-current="page"');
    // The header and the footer name the store's pages with the platform's words.
    expect(html).toContain("[nav.about]");
    expect(html).toContain("[policy.returns]");
    expect(html).toContain('href="/policies/privacy"');
  });

  it("shows what the merchant wrote in place of the fact, and leaves out a section that is off or empty", () => {
    const html = render("home", { settings: { home: { hero: { title: { en: "Linen, made slowly" } }, highlights: { show: false }, closing: { title: { en: "" } } } } });
    expect(html).toContain(">Linen, made slowly</h1>");
    expect(html).not.toContain("Why choose us");
    expect(html).not.toContain('id="closing-title"');
  });

  it("shows a picture only when the store has that file, with its size, and the logo in the header", () => {
    const settings = { home: { hero: { picture: PHOTO } }, header: { showName: false } };
    const withFiles = render("home", { settings, facts: { logo: { main: LOGO, dark: null } }, files: [PHOTO, LOGO] });
    expect(withFiles).toContain(`src="/media/${PHOTO}"`);
    expect(withFiles).toContain('width="1200" height="900"');
    expect(withFiles).toContain(`<img src="/media/${LOGO}" alt="Test Business 1"`);
    const gone = render("home", { settings });
    expect(gone).not.toContain("<img");
    expect(gone).toContain(">Test Business 1</span>");
  });

  it("plays the opening's video in its picture's place: muted, in its place, nothing asked for before it is near, and playable with no script", () => {
    const VIDEO = "33333333-3333-4333-8333-333333333333";
    const settings = { home: { hero: { picture: PHOTO, video: VIDEO } } };
    const html = render("home", { settings, files: [PHOTO], videos: [VIDEO] });
    const video = /<video[^>]*>/.exec(html)![0];
    for (const part of [`src="/media/${VIDEO}/video"`, 'preload="none"', "muted", "playsInline", "loop", '[video.label]']) expect(video.toLowerCase(), part).toContain(part.toLowerCase());
    // The merchant's own picture is what shows before it plays, and it has no controls of its own: it is part of the look.
    expect(video).toContain(`poster="/media/${PHOTO}"`);
    expect(video).not.toContain("controls");
    // With no script the same video lies over it, with the browser's controls.
    expect(html).toMatch(/<noscript><video[^>]*controls=""[^>]*><\/video><\/noscript>/);
    // Its own poster where the store set no picture; the picture alone where the video is gone.
    expect(render("home", { settings: { home: { hero: { video: VIDEO } } }, videos: [VIDEO] })).toContain(`poster="/media/${VIDEO}"`);
    const gone = render("home", { settings, files: [PHOTO] });
    expect(gone).not.toContain("<video");
    expect(gone).toContain(`<img src="/media/${PHOTO}"`);
  });

  it("reads in the page's language, and in the default language where a text is not written", () => {
    const html = render("home", { language: "ar", settings: { home: { hero: { title: { en: "Linen, made slowly" } } } }, facts: { languages: ["en", "ar"] } });
    expect(html).toContain("ليه تختارنا");
    expect(html).toContain(">Linen, made slowly</h1>");
  });

  it("links out only to a safe address, in a new tab", () => {
    const html = render("home", { settings: { home: { hero: { button: { to: { kind: "url", url: "https://example.test/shop" } } } } } });
    expect(html).toContain('href="https://example.test/shop" target="_blank" rel="noopener noreferrer"');
  });

  it("has an about page, a contact page with the brief's channels, each policy, and a page for nothing", () => {
    expect(render("about")).toContain(">About us</h1>");
    const contact = render("contact", { facts: { channels: [{ channel: "instagram", handle: "https://www.instagram.com/test-business-1" }, { channel: "whatsapp", handle: "+20 100 000 0000" }] } });
    expect(contact).toContain('href="https://www.instagram.com/test-business-1"');
    expect(contact).toContain("+20 100 000 0000");
    expect(render("contact")).toContain("[contact.empty]");
    expect(render("returns")).toContain("[policy.empty]");
    expect(render("returns", { settings: { site: { policies: { returns: { en: "Return within 14 days.\n\nUnused only.", ar: "" } } } } })).toContain("<p class=\"whitespace-pre-line\">Unused only.</p>");
    const missing = render("notFound");
    expect(missing).toContain("[notFound.title]");
    expect(missing).toContain("[notFound.back]");
    // Inside the store's own header and footer, and in the merchant's words once written.
    expect(missing).toContain("[nav.about]");
    const own = render("notFound", { settings: { notFound: { title: { en: "Nothing on this shelf" } } } });
    expect(own).toContain(">Nothing on this shelf</h1>");
    expect(own).toContain("[notFound.text]");
  });

  it("shows the announcement line only when it is switched on and written", () => {
    expect(render("home")).not.toContain("[announcement.label]");
    expect(render("home", { settings: { site: { announcement: { show: true } } } })).not.toContain("[announcement.label]");
    expect(render("home", { settings: { site: { announcement: { show: false, text: { en: "Free delivery this week" } } } } })).not.toContain("Free delivery this week");
    const shown = render("about", { settings: { site: { announcement: { show: true, text: { en: "Free delivery this week" } } } } });
    expect(shown).toContain('aria-label="[announcement.label]"');
    expect(shown).toContain("Free delivery this week");
    // Before the header: the first thing on every page.
    expect(shown.indexOf("Free delivery this week")).toBeLessThan(shown.indexOf("<header"));
  });

  it("links to the store's social pages in the footer, in a new tab", () => {
    expect(render("home")).not.toContain("[social.label]");
    const html = render("home", { settings: { site: { social: [{ network: "instagram", url: "https://www.instagram.com/test-business-1" }, { network: "tiktok", url: "https://www.tiktok.com/@test-business-1" }] } } });
    expect(html).toContain('aria-label="[social.label]"');
    expect(html).toContain('<a href="https://www.instagram.com/test-business-1" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain(">TikTok</a>");
  });

  it("offers the page's other language as a link, and none in a store with one", () => {
    expect(render("about")).not.toContain("[language.ar]");
    const html = render("about", { alternates: [{ language: "ar", href: "/ar/about" }] });
    expect(html).toContain('<a href="/ar/about" lang="ar" hrefLang="ar" aria-label="[language.label]: [language.ar]"');
  });

  it("shows the default language's text where the page's language has none", () => {
    const settings = { home: { hero: { title: { en: "Bags that last", ar: "" } } }, about: { title: { en: "About us", ar: "من نحن" } } };
    expect(render("home", { settings, language: "ar", facts: { languages: ["en", "ar"] } })).toContain(">Bags that last</h1>");
    expect(render("about", { settings, language: "ar", facts: { languages: ["en", "ar"] } })).toContain(">من نحن</h1>");
  });

  it("writes a merchant's text as text, never as markup", () => {
    expect(render("home", { settings: { home: { hero: { title: { en: "<script>alert(1)</script>" } } } } })).not.toContain("<script>");
  });

  describe("the catalog", () => {
    it("has one main heading on each of its pages", () => {
      for (const page of ["products", "category", "search"] as const) expect(render(page, { catalog: { ...shop, list: { ...list, kind: page } } }).match(/<h1/g), page).toHaveLength(1);
      expect(render("product", { catalog: { ...shop, product }, files: [PHOTO] }).match(/<h1/g)).toHaveLength(1);
    });

    it("draws the menu in the order it is handed, then the search once the store shows products, the account and the cart", () => {
      const menu = [
        { key: "products", label: "[nav.products]", href: "/products", current: false },
        { key: "page:sale", label: "Sale", href: "/pages/sale", current: false },
        { key: "home", label: "[nav.home]", href: "/", current: false },
      ];
      const html = render("about", { catalog: { ...shop, accountHref: "/account", cartHref: "/cart" }, menu });
      const at = (part: string) => html.indexOf(part);
      expect(at('href="/products"')).toBeLessThan(at('href="/pages/sale"'));
      expect(at('href="/pages/sale"')).toBeLessThan(at(">[nav.home]<"));
      expect(at(">[nav.home]<")).toBeLessThan(at('href="/search"'));
      expect(at('href="/search"')).toBeLessThan(at('href="/account" rel="nofollow"'));
      expect(at('href="/account" rel="nofollow"')).toBeLessThan(at('href="/cart" rel="nofollow"'));
      expect(render("about", { catalog: { ...shop, open: false } })).not.toContain("[nav.search]");
      expect(render("about")).not.toContain("[nav.search]");
      expect(render("about", { catalog: shop })).not.toContain("[nav.account]");
    });

    it("leads from the home page to the categories, when there is more than the whole store", () => {
      const categories = [
        { label: "All", href: "/products", current: false },
        { label: "Bags", href: "/categories/bags", current: false },
        { label: "Shoes", href: "/categories/shoes", current: false },
      ];
      expect(render("home", { catalog: { ...shop, categories } })).toContain('href="/categories/shoes"');
      expect(render("home", { catalog: { ...shop, categories: categories.slice(0, 2) } })).not.toContain("[catalog.categories]");
    });

    it("shows the first products on the home page, unless the section is off or there are none", () => {
      expect(render("home", { catalog: shop })).toContain("Test bag");
      expect(render("home", { catalog: { ...shop, featured: [] } })).not.toContain("products-title");
      expect(render("home", { catalog: shop, settings: { home: { products: { show: false } } } })).not.toContain("Test bag");
    });

    it("draws a list with its links, its price form and its pages", () => {
      const html = render("category", { catalog: { ...shop, list } });
      expect(html).toContain("<h1");
      expect(html).toContain("Bags</h1>");
      expect(html).toContain("1 product");
      expect(html).toContain(`href="/categories/bags?sort=newest"`);
      expect(html).toContain(`aria-current="true"`);
      // The price form sends what the list already carries, and the search form asks the search page.
      expect(html).toContain(`<input type="hidden" name="sort" value="newest"/>`);
      expect(html).toContain(`name="priceMin" value="10"`);
      expect(html).toContain(`action="/search"`);
      expect(html).toContain(`href="/categories/bags?page=2"`);
      // A card says a price that is the lowest, the one it was, and that it is sold out.
      expect(html).toContain("[product.from]");
      expect(html).toContain("<s ");
      expect(html).toContain("[product.outOfStock]");
    });

    it("says why a list is empty", () => {
      const emptyList = { ...list, items: [], pages: null };
      expect(render("category", { catalog: { ...shop, list: emptyList } })).toContain("[catalog.empty]");
      expect(render("search", { catalog: { ...shop, list: { ...emptyList, kind: "search", query: "zz" } } })).toContain("[search.empty]");
      expect(render("search", { catalog: { ...shop, list: { ...emptyList, kind: "search", notice: "short" } } })).toContain("[search.short]");
      expect(render("search", { catalog: { ...shop, list: { ...emptyList, kind: "search", notice: "limited" } } })).toContain(`role="alert"`);
    });

    it("draws a product: its choices as links, a button that takes no press where nothing is bought (a preview), and what it states", () => {
      const html = render("product", { catalog: { ...shop, product }, files: [PHOTO] });
      expect(html).toContain(`href="/products/test-bag-0a1b2c3d?variant=v1"`);
      // A choice no variant has is said, and is no link.
      expect(html).toContain(`<span aria-disabled="true"`);
      expect(html).toMatch(/<button type="button" disabled=""/);
      expect(html).not.toContain("/api/cart");
      expect(html).toContain("[product.addToCart]");
      expect(html).toContain("[product.addToCart.soon]");
      expect(html).toContain("<dt");
      expect(html).toContain(`href="https://wa.me/?text=x"`);
      expect(html).toContain(`data-copy="https://test-store.example/products/test-bag-0a1b2c3d"`);
      expect(html).toContain("[product.others]");
      expect(render("product", { catalog: { ...shop, product: { ...product, available: false } } })).toContain("[product.unavailable]");
    });

    it("draws the form that adds the chosen variant to the cart, asking the product's questions, and links to the cart", () => {
      const buy = { action: "/api/cart", next: "/cart", variantId: "v1", maxQuantity: 99, questions: [{ name: "answer.f1", label: "Engraving", required: true, maxLength: 20 }, { name: "answer.f2", label: "Gift note", required: false, maxLength: 200 }] };
      const html = render("product", { catalog: { ...shop, cartHref: "/cart", product: { ...product, buy } } });
      expect(html).toMatch(/<form [^>]*action="\/api\/cart" method="post"/);
      expect(html).toContain(`name="variantId" value="v1"`);
      expect(html).toContain(`name="next" value="/cart"`);
      expect(html).toMatch(/<input id="buy-answer.f1" required="" maxLength="20"[^>]*name="answer.f1"/);
      expect(html).toMatch(/<input id="buy-answer.f2" maxLength="200"[^>]*name="answer.f2"/);
      expect(html).toMatch(/type="number"[^>]*min="1" max="99"[^>]*name="quantity"/);
      expect(html).toContain("[product.optional]");
      expect(html).toMatch(/<button type="submit"[^>]*>\[product.addToCart\]/);
      expect(html).toContain(`href="/cart"`);
      expect(render("product", { catalog: { ...shop, product } })).not.toContain("[nav.cart]");
    });

    it("draws a formatted section from its tree: structure only, and a picture that is gone is left out", () => {
      const html = render("product", { catalog: { ...shop, product }, files: [PHOTO] });
      expect(html).toContain("Washing</span></h3>");
      expect(html).toContain("<strong");
      expect(html).toContain(`<a href="/returns"`);
      expect(html).toContain("<ul");
      expect(html).toContain(`<th scope="col"`);
      expect(html).toContain(`alt="A label"`);
      expect(html).not.toContain("Gone");
      expect(html).not.toContain("style=");
    });
  });
});
