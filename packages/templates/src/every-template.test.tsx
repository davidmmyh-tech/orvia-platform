import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALL_USES, defaultSettings, demoPictureId, demoSettings, isTemplateKey, type Language, LANGUAGES, PAGE_KEYS, pagePath, PLATFORM_PAGES, POLICY_KEYS, PRODUCT_OFFERS, readSettings, type ShownPage, type StoreFacts, type TemplateDefinition, type TemplateKey, templates } from "./index.ts";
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

/** The catalog's lists: only a template that offers a list of products (`uses.products`) draws them. */
const LISTS: readonly ShownPage[] = ["products", "category", "search"];

/** What a page is handed that a visitor could meet: the catalog's part it needs, or a custom page. A store selling one product has it whole on its home page. */
function handed(page: ShownPage, one: boolean): Pick<Props, "catalog" | "custom"> {
  const catalog = { ...shop, cartHref: "/cart", accountHref: "/account" };
  if (page === "home" && one) return { catalog: { ...catalog, product }, custom: null };
  if (page === "custom") return { catalog, custom: { title: "Winter", tree: [{ tag: "h1", children: ["Winter"] }], css: "", language: "en", blocks: {} } };
  if (page === "product") return { catalog: { ...catalog, product }, custom: null };
  if (page === "products" || page === "category" || page === "search") return { catalog: { ...catalog, list: { ...list, kind: page } }, custom: null };
  return { catalog, custom: null };
}

describe.each(Object.keys(templates).filter(isTemplateKey))("template %s", (key: TemplateKey) => {
  const template = templates[key] as unknown as TemplateDefinition<unknown>;
  const view = views[key] as TemplateView<unknown>;
  const one = template.uses.products === "one";
  const pages = PAGES.filter((page) => !one || !LISTS.includes(page));
  const read = (settings: object) => readSettings(template, settings, template.version)!;
  const render = (page: ShownPage, change: Partial<Props> = {}): string => {
    const language = change.language ?? "en";
    return renderToStaticMarkup(
      <view.Page
        settings={defaultSettings(template)}
        facts={facts}
        language={language}
        page={page}
        {...handed(page, one)}
        menu={[
          { key: "home", label: "[nav.home]", href: "/", current: page === "home" },
          { key: "products", label: "[nav.products]", href: "/products", current: page === "products" },
          { key: "about", label: "[nav.about]", href: "/about", current: page === "about" },
          { key: "contact", label: "[nav.contact]", href: "/contact", current: page === "contact" },
          { key: "page:winter-sale", label: "Winter sale", href: "/pages/winter-sale", current: page === "custom" },
        ]}
        address={(path) => path}
        alternates={[{ language: other[language], href: `/${other[language]}` }]}
        href={(to) => (typeof to === "string" ? pagePath(to) : to.kind === "page" ? pagePath(to.page) : to.url)}
        picture={(id) => (id === LOGO || id === PHOTO ? { src: `/media/${id}`, width: 1200, height: 900 } : null)}
        model={(id) => (id ? { src: `/media/${id}` } : null)}
        video={(id) => (id ? { src: `/media/${id}/video`, poster: { src: `/media/${id}`, width: 480, height: 270 }, width: 1280, height: 720 } : null)}
        text={(word) => `[${word}]`}
        {...change}
      />,
    );
  };

  it("puts each of the platform's pages between its own header and footer, as it is handed, with no main of its own", () => {
    for (const page of PLATFORM_PAGES) {
      const html = render(page, { platform: <main id="main">[platform page]</main> });
      expect(html.indexOf("<header")).toBeGreaterThan(-1);
      expect(html.indexOf("<header")).toBeLessThan(html.indexOf("[platform page]"));
      expect(html.indexOf("[platform page]")).toBeLessThan(html.lastIndexOf("<footer"));
      expect(html.match(/<main/g)).toHaveLength(1);
    }
  });

  it("draws the store's menu in the order it is handed, whatever its own look", () => {
    const menu = [
      { key: "contact", label: "[nav.contact]", href: "/contact", current: false },
      { key: "page:winter-sale", label: "Winter sale", href: "/pages/winter-sale", current: false },
      { key: "products", label: "[nav.products]", href: "/products", current: false },
    ];
    const html = render("home", { menu });
    const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    expect(header.indexOf('href="/contact"')).toBeLessThan(header.indexOf('href="/pages/winter-sale"'));
    expect(header.indexOf('href="/pages/winter-sale"')).toBeLessThan(header.indexOf('href="/products"'));
  });

  it("shows no search where the store shows no product, and no account or cart where it takes no orders", () => {
    const html = render("home", { catalog: { ...shop, open: false } });
    for (const word of ["[nav.search]", "[nav.account]", "[nav.cart]"]) expect(html, word).not.toContain(word);
  });

  it("tells the Web designer what its pages draw, as facts, for the fill (fill.md)", () => {
    expect(template.forDesigner.trim().length).toBeGreaterThan(80);
    // What its pages draw, never who it is for or how a site should turn out: what the store has is said apart (`describeUses`).
    expect(template.forDesigner).not.toMatch(/\bsuits?\b|looks finished|should|ideal/i);
  });

  it("says its look and feel, for whoever makes a picture for a store drawn with it (templates.md)", () => {
    expect(template.look.trim().length).toBeGreaterThan(80);
    expect(template.look).toContain("Pictures in this look");
    // Facts about the look, like `forDesigner`; and never a colour or a font, which are the store's own.
    expect(template.look).not.toMatch(/\bsuits?\b|looks finished|should|ideal|#[0-9a-f]{3,6}\b/i);
  });

  it("says which of the store's features it uses, from the platform's own list (templates.md, \"What a template uses\")", () => {
    expect(PRODUCT_OFFERS).toContain(template.uses.products);
    expect(Object.keys(template.uses).sort()).toEqual(Object.keys(ALL_USES).sort());
  });

  it("names the kinds of products it is made for, in both languages", () => {
    expect(template.productTypes.length).toBeGreaterThanOrEqual(2);
    for (const type of template.productTypes) for (const language of LANGUAGES) expect(type[language].trim(), JSON.stringify(type)).not.toBe("");
  });

  it("brings a sample store that suits it and fits its settings, in both languages (demo.md)", () => {
    const { demo } = template;
    expect(demoSettings(template)).not.toBeNull();
    expect(demo.facts.languages).toEqual(expect.arrayContaining([...LANGUAGES]));
    const words = [...demo.categories.map((item) => item.name), ...demo.filters.flatMap((filter) => [filter.name, ...filter.choices]), ...demo.products.flatMap((product) => [product.title, product.description]), demo.delivery.name, demo.delivery.time];
    for (const word of words) for (const language of LANGUAGES) expect(word[language], JSON.stringify(word)).not.toBe("");
    // Enough to fill a list and its categories; every product in a category the sample has, with choices its filters have.
    expect(demo.products.length).toBeGreaterThanOrEqual(one ? 1 : 6);
    expect(new Set(demo.products.map((product) => product.slug)).size).toBe(demo.products.length);
    for (const product of demo.products) {
      expect(demo.categories.map((item) => item.slug), product.slug).toContain(product.category);
      for (const choice of product.specs) expect(demo.filters.some((filter) => choice < filter.choices.length), product.slug).toBe(true);
      expect(product.compareAt === null || product.compareAt > product.price, product.slug).toBe(true);
    }
    // Every picture it points at is one it lists, each with words for someone who cannot see it, and the logo among them.
    const named = new Set(Object.keys(demo.pictures));
    expect(named.has("logo")).toBe(true);
    expect(demo.facts.logo.main).toBe(demoPictureId("logo"));
    for (const product of demo.products) expect(named, product.slug).toContain(product.picture);
    for (const [name, { alt }] of Object.entries(demo.pictures)) for (const language of LANGUAGES) expect(alt[language], name).not.toBe("");
    expect(new Set([...named].map(demoPictureId)).size).toBe(named.size);
    // The sample cart has something in it, all of it a product that can be bought.
    expect(demo.cart.length).toBeGreaterThan(0);
    for (const line of demo.cart) {
      const product = demo.products[line.product];
      expect(product?.available, String(line.product)).toBe(true);
      expect(line.value === undefined || (product?.option?.values.length ?? 0) > line.value).toBe(true);
    }
  });

  it("is known by its own key, and says in both languages what it is called and whom it suits", () => {
    expect(template.key).toBe(key);
    for (const language of LANGUAGES) {
      expect(template.name[language]).not.toBe("");
      expect(template.summary[language]).not.toBe("");
    }
  });

  it.each(pages)("draws %s in both languages, in one main part, with one main heading, between the store's header and footer", (page) => {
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

  it("leads from every page to the menu's entries, the policies, the search, the account, the cart and the other language", () => {
    for (const page of pages) {
      const html = render(page);
      for (const path of ["/", "/about", "/contact", ...POLICY_KEYS.map((policy) => pagePath(policy)), "/products", "/pages/winter-sale", "/search"]) expect(html, `${page}: ${path}`).toContain(`href="${path}"`);
      for (const path of ["/account", "/cart"]) expect(html, `${page}: ${path}`).toContain(`href="${path}" rel="nofollow"`);
      expect(html, page).toMatch(/<a href="\/ar" lang="ar" hrefLang="ar"/);
    }
  });

  it("is a complete home page from the store's facts alone, with products or without", () => {
    const html = render("home");
    // A store selling one product puts its name first; a list, the store's.
    expect(html).toContain(one ? "Test bag</h1>" : "Test Business 1</h1>");
    expect(html).toContain("Hand-made test goods for people who test.");
    expect(html).toContain("Test bag");
    // One product is bought from the home page itself.
    if (one) expect(html).toContain("[product.addToCart");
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

  it("draws the business's public contact on the contact page and in its footer, and nothing of an address it was not handed (business-details.md)", () => {
    const address = { governorate: { key: "CAI", name: { en: "Cairo", ar: "القاهرة" } }, area: { key: "3", name: { en: "Maadi", ar: "المعادي" } }, street: "12 Test Street", landmark: "Beside the test pharmacy", mapsLink: "https://maps.app.goo.gl/test1" };
    const hours = { days: { "0": [{ from: "10:00", to: "18:00" }], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } };
    const contact = { phone: "+201001234567", whatsapp: "+201112223334", email: "hello@test-shop-1.example", address, hours };
    const html = render("contact", { facts: { ...facts, contact } });
    // Each as a real link, with the platform's words; the address whole, with its map; the hours as rows.
    for (const part of ['href="tel:+201001234567"', 'href="https://wa.me/201112223334"', 'href="mailto:hello@test-shop-1.example"', 'href="https://maps.app.goo.gl/test1"', "12 Test Street, Beside the test pharmacy, Maadi, Cairo", "[contact.phone]", "[contact.whatsapp]", "[contact.email]", "[contact.address]", "[contact.map]", "[contact.hours]", "[contact.closed]", "10:00 – 18:00"]) expect(html, part).toContain(part);
    expect(render("contact", { language: "ar", facts: { ...facts, contact } })).toContain("12 Test Street، Beside the test pharmacy، المعادي، القاهرة");
    // The footer of every page: the phone, the email and where it is, never the street.
    const footer = (page: string) => page.slice(page.lastIndexOf("<footer"));
    const home = footer(render("home", { facts: { ...facts, contact } }));
    for (const part of ['href="tel:+201001234567"', 'href="mailto:hello@test-shop-1.example"', "Maadi, Cairo"]) expect(home, part).toContain(part);
    expect(home).not.toContain("12 Test Street");

    // A private address is not handed: the rest is drawn, and nothing of where the business is.
    const kept = render("contact", { facts: { ...facts, contact: { ...contact, address: null } } });
    expect(kept).toContain('href="tel:+201001234567"');
    for (const part of ["Maadi", "Test Street", "maps.app", "[contact.address]", "[contact.map]"]) expect(kept, part).not.toContain(part);
    // With no contact at all the page is what it was, for a store from before this and for one with nothing typed.
    expect(render("contact", { facts: { ...facts, contact: { phone: null, whatsapp: null, email: null, address: null, hours: null } } })).toBe(render("contact"));
    expect(render("contact")).not.toContain("data-contact");
    // The brief's channels are said to be missing only when the page shows no way to reach the store at all.
    expect(render("contact", { facts: { ...facts, channels: [] } })).toContain("[contact.empty]");
    expect(render("contact", { facts: { ...facts, channels: [], contact } })).not.toContain("[contact.empty]");
    // WhatsApp is said once: the details' number, and the brief's channel only while the details have none.
    const channels = [{ channel: "instagram", handle: "https://www.instagram.com/test-business-1" }, { channel: "whatsapp_business", handle: "+20 100 000 0000" }, { channel: "other", handle: "https://wa.me/201000000000" }];
    const once = render("contact", { facts: { ...facts, channels, contact } });
    expect(once.match(/whatsapp|wa\.me/gi)).toHaveLength(2); // its label and its link
    expect(once).toContain("test-business-1");
    expect(render("contact", { facts: { ...facts, channels, contact: { ...contact, whatsapp: null } } })).toContain("+20 100 000 0000");
    // Its sample store shows a whole contact, its address public.
    expect(template.demo.facts.contact).toMatchObject({ phone: expect.stringMatching(/^\+20100000000\d$/), email: expect.stringMatching(/\.example$/), address: { street: expect.any(String), mapsLink: null }, hours: expect.any(Object) });
  });

  it("places the platform's message form on the contact page, under the ways to reach the store, and nowhere else (messages.md)", () => {
    const form = <section id="contact-form">[contact form]</section>;
    const html = render("contact", { contact: form });
    expect(html).toContain("[contact form]");
    expect(html.indexOf("test-business-1")).toBeLessThan(html.indexOf("[contact form]"));
    expect(html.indexOf("[contact form]")).toBeLessThan(html.lastIndexOf("<footer"));
    expect(render("contact")).not.toContain("[contact form]");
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
    if (!one) expect(html).toContain("[product.others]");
    expect(html).toContain('data-copy="https://test-store.example/products/test-bag-0a1b2c3d"');
    expect(render("product")).toContain("[product.addToCart.soon]");
  });

  it.skipIf(one)("finds: the search, the categories, the sorts, the filters, the price and the pages of a list, and why it is empty", () => {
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
