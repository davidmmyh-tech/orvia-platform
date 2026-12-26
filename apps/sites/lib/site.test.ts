import { defaultSettings, essential, showcase, type StoreFacts } from "@orvistra/templates";
import { describe, expect, it } from "vitest";
import { inLanguage, pageAt, pageMeta, pageTitle, reportAddress, sampleModelOf, type SiteData, siteOf, storeMetadata, viewProps } from "./site";

const PHOTO = "00000000-0000-4000-8000-0000000000f2";
const facts: StoreFacts = {
  name: "Test Business 1",
  offer: null,
  logo: { main: null, dark: null },
  colors: { main: null, accent: null, background: null, text: null },
  fonts: { heading: null, body: null },
  channels: [],
  country: "EG",
  languages: ["en"],
  defaultLanguage: "en",
};
const LOGO = "00000000-0000-4000-8000-0000000000f1";
/** A store in both languages, Arabic at the root. */
const bilingual = { ...facts, languages: ["ar", "en"] as StoreFacts["languages"], defaultLanguage: "ar" as const };
const data = (change: Partial<SiteData> = {}): SiteData => ({ template: "essential", version: essential.version, settings: defaultSettings(essential), facts, pictures: {}, ...change });

describe("siteOf", () => {
  it("reads saved settings with the template's own schema, in the store's default language", () => {
    const site = siteOf(data({ settings: { footer: { note: { en: "Made in a test." } } }, facts: { ...facts, defaultLanguage: "ar" } }));
    expect(site.template).toBe("essential");
    expect(site.language).toBe("ar");
    expect((site.settings as { footer: { note: unknown } }).footer.note).toEqual({ en: "Made in a test.", ar: "" });
  });

  it("draws the defaults for a template, a version or settings this app cannot read", () => {
    const defaults = defaultSettings(essential);
    expect(siteOf(data({ template: "not-built-yet", settings: { anything: true } }))).toMatchObject({ template: "essential", settings: defaults });
    expect(siteOf(data({ version: essential.version + 1 })).settings).toEqual(defaults);
    expect(siteOf(data({ settings: { theme: { corners: "pointy" } } })).settings).toEqual(defaults);
  });
});

describe("a page's props", () => {
  it("finds the page of a path", () => {
    expect(pageAt(undefined)).toBe("home");
    expect(pageAt(["about"])).toBe("about");
    expect(pageAt(["policies", "privacy"])).toBe("privacy");
    expect(pageAt(["-", "missing"])).toBe("notFound");
  });

  it("writes addresses on the store's own host, and under the token in a preview", () => {
    const site = siteOf(data({ pictures: { [PHOTO]: { width: 1200, height: 900 } } }));
    const live = viewProps(site, "home", "");
    expect(live.href("home")).toBe("/");
    expect(live.href("returns")).toBe("/policies/returns");
    expect(live.href({ kind: "page", page: "contact" })).toBe("/contact");
    expect(live.href({ kind: "url", url: "https://example.test/shop" })).toBe("https://example.test/shop");
    expect(live.picture(PHOTO)).toEqual({ src: `/media/${PHOTO}`, width: 1200, height: 900 });

    const preview = viewProps(site, "about", "/a-token");
    expect(preview.href("home")).toBe("/a-token");
    expect(preview.href("about")).toBe("/a-token/about");
    expect(preview.picture(PHOTO)?.src).toBe(`/a-token/media/${PHOTO}`);
  });

  it("plays a video the settings name while it is still the workspace's, from its copy where the store has one", () => {
    const VIDEO = "00000000-0000-4000-8000-0000000000f4";
    const video = { width: 1280, height: 720, durationMs: 8000, poster: { width: 480, height: 270 }, copies: { version: "v1", names: ["320.webp", "480.webp", "video.mp4"] } };
    // A preview, or a server with no public folder: no copy is named, so everything is asked of the API.
    const plain = siteOf(data({ videos: { [VIDEO]: video } }));
    expect(plain.videos[VIDEO]).toEqual({ width: 1280, height: 720, durationMs: 8000, poster: { width: 480, height: 270 } });
    expect(viewProps(plain, "home", "/a-token").video(VIDEO)).toEqual({ src: `/a-token/media/${VIDEO}/video`, poster: { src: `/a-token/media/${VIDEO}`, width: 480, height: 270 }, width: 1280, height: 720 });
    const copied = viewProps(siteOf(data({ videos: { [VIDEO]: video } }), true), "home", "").video(VIDEO);
    expect(copied).toMatchObject({ src: `/media/${VIDEO}/v1/video.mp4`, poster: { src: `/media/${VIDEO}/v1/480.webp`, srcSet: `/media/${VIDEO}/v1/320.webp 320w, /media/${VIDEO}/v1/480.webp 480w` } });
    // None chosen, one that is gone, a name every object has; and an API that does not say.
    for (const id of [null, "", "00000000-0000-4000-8000-0000000000f9", "constructor"]) expect(viewProps(plain, "home", "").video(id)).toBeNull();
    expect(siteOf(data()).videos).toEqual({});
  });

  it("shows a model the settings name, and in a preview only, the template's sample model, marked, where none is chosen", () => {
    const MODEL = "00000000-0000-4000-8000-0000000000f3";
    const site = siteOf(data({ template: "showcase", version: showcase.version, settings: defaultSettings(showcase), models: [MODEL] }));
    const sample = sampleModelOf("showcase")!;
    expect(sample).toBeTruthy();
    expect(sampleModelOf("essential")).toBeNull();

    expect(viewProps(site, "home", "").model(MODEL)).toEqual({ src: `/media/${MODEL}` });
    expect(viewProps(site, "home", "").model("")).toBeNull();
    expect(viewProps(site, "home", "").model("00000000-0000-4000-8000-0000000000f9")).toBeNull();

    const preview = { ...site, sampleModels: true };
    expect(viewProps(preview, "home", "/a-token").model("")).toEqual({ src: `/a-token/media/${sample}`, sample: true });
    expect(viewProps(preview, "home", "/a-token").model(MODEL)).toEqual({ src: `/a-token/media/${MODEL}` });
    // A model chosen and since gone is not replaced: the editor says it is gone.
    expect(viewProps(preview, "home", "/a-token").model("00000000-0000-4000-8000-0000000000f9")).toBeNull();
  });

  it("puts a language that is not the default under its code, in every address but a picture's", () => {
    const site = siteOf(data({ facts: bilingual, pictures: { [PHOTO]: { width: 1200, height: 900 } } }));
    expect(site.language).toBe("ar");
    const arabic = viewProps(site, "about", "");
    expect(arabic.href("contact")).toBe("/contact");
    expect(arabic.alternates).toEqual([{ language: "en", href: "/en/about" }]);
    expect(reportAddress(site)).toBe("/report");

    const english = inLanguage(site, "en");
    expect(english.language).toBe("en");
    const page = viewProps(english, "home", "");
    expect(page.href("home")).toBe("/en");
    expect(page.href("returns")).toBe("/en/policies/returns");
    expect(page.text("nav.about")).toBe("About");
    expect(page.picture(PHOTO)?.src).toBe(`/media/${PHOTO}`);
    expect(page.alternates).toEqual([{ language: "ar", href: "/" }]);
    expect(reportAddress(english)).toBe("/en/report");
    // In a preview the token comes first; a page that is not there leads to the other language's home.
    expect(viewProps(english, "about", "/a-token").href("about")).toBe("/a-token/en/about");
    expect(viewProps(english, "notFound", "/a-token").alternates).toEqual([{ language: "ar", href: "/a-token" }]);
    // A store with one language offers no other.
    expect(viewProps(siteOf(data()), "home", "").alternates).toEqual([]);
  });

  it("is in the store's default language for a segment that is none of its languages", () => {
    const site = siteOf(data({ facts: bilingual }));
    for (const asked of ["ar", "fr", "", "constructor"]) expect(inLanguage(site, asked).language).toBe("ar");
    expect(inLanguage(siteOf(data()), "ar").language).toBe("en");
  });

  it("names the tab's icon and the shared link's picture from the logo, and the page's other languages", () => {
    const site = siteOf(data({ facts: { ...bilingual, offer: "Hand-made test goods.", logo: { main: LOGO, dark: null } }, pictures: { [LOGO]: { width: 240, height: 80 } } }));
    const meta = pageMeta(inLanguage(site, "en"), "about", "");
    expect(meta).toEqual({ title: "About | Test Business 1", description: "Hand-made test goods.", logo: { icons: [{ url: `/media/${LOGO}` }], touch: `/media/${LOGO}`, share: { url: `/media/${LOGO}` }, mark: `/media/${LOGO}` }, languages: { ar: "/about", en: "/en/about" }, canonical: "/en/about", fallback: "/about" });
    const shared = storeMetadata(meta, inLanguage(site, "en"), { origin: "https://test-store-1.stores.test", indexable: true });
    expect(shared.icons).toEqual({ icon: [{ url: `/media/${LOGO}` }], apple: `/media/${LOGO}` });
    expect(String(shared.metadataBase)).toBe("https://test-store-1.stores.test/");
    // Its one address, and the same page in each language; a visitor with neither language gets the store's default one.
    expect(shared.alternates).toEqual({ canonical: "/en/about", languages: { ar: "/about", en: "/en/about", "x-default": "/about" } });
    expect(shared.openGraph).toMatchObject({ siteName: "Test Business 1", title: "About | Test Business 1", description: "Hand-made test goods.", url: "/en/about", locale: "en_EG", images: [{ url: `/media/${LOGO}` }] });
    expect(shared.robots).toEqual({ index: true, follow: true });
    // Where stores are not to be listed (a staging server), and a page at no address: not listed.
    expect(storeMetadata(meta, site, { origin: "https://test-store-1.stores.test", indexable: false }).robots).toEqual({ index: false, follow: false });
    const missing = storeMetadata(pageMeta(site, "notFound", ""), site, { origin: "https://test-store-1.stores.test", indexable: true });
    expect(missing.robots).toEqual({ index: false, follow: false });
    expect(missing.alternates).toBeUndefined();

    // No logo, or one whose file is gone: no icon and no picture. One language, or no such page: no other addresses.
    expect(pageMeta(siteOf(data({ facts: { ...facts, logo: { main: LOGO, dark: null } } })), "home", "")).toEqual({ title: "Test Business 1", description: null, logo: null, languages: {}, canonical: "/", fallback: null });
    expect(pageMeta(site, "notFound", "").languages).toEqual({});
    // A preview has an icon and tells nobody an address.
    const preview = storeMetadata(pageMeta(site, "home", "/a-token"), site, null);
    expect(preview.icons).toEqual({ icon: [{ url: `/a-token/media/${LOGO}` }], apple: `/a-token/media/${LOGO}` });

    // A public store whose copies are made: the tab, a phone and a shared link each get the shape made for them, and a page its widths.
    const copies = { version: "v1-ffffff", names: ["240.webp", "icon-32.png", "icon-180.png", "icon-192.png", "icon-512.png", "share.jpg"] };
    const made = siteOf(data({ facts: { ...facts, logo: { main: LOGO, dark: null } }, pictures: { [LOGO]: { width: 240, height: 80, copies } } }), true);
    const madeMeta = storeMetadata(pageMeta(made, "home", ""), made, { origin: "https://test-store-1.stores.test", indexable: true });
    expect(madeMeta.icons).toMatchObject({ apple: `/media/${LOGO}/v1-ffffff/icon-180.png` });
    expect(madeMeta.openGraph).toMatchObject({ images: [{ url: `/media/${LOGO}/v1-ffffff/share.jpg`, width: 1200, height: 630 }] });
    expect(viewProps(made, "home", "").picture(LOGO)).toEqual({ src: `/media/${LOGO}/v1-ffffff/240.webp`, srcSet: `/media/${LOGO}/v1-ffffff/240.webp 240w`, width: 240, height: 80 });
    // The same answer read where copies are not served (a preview, a server with no public folder): none is named.
    expect(viewProps(siteOf(data({ pictures: { [LOGO]: { width: 240, height: 80, copies } } })), "home", "").picture(LOGO)).toEqual({ src: `/media/${LOGO}`, width: 240, height: 80 });
    expect(preview.openGraph).toBeUndefined();
    expect(preview.alternates).toBeUndefined();
    expect(preview.robots).toBeUndefined();
  });

  it("says of a page what the merchant wrote for it, and otherwise its name and what the store sells, within what a result shows", () => {
    const long = "Hand-made test goods, stitched one at a time in a small workshop. ".repeat(5);
    const written = { site: { seo: { about: { title: { en: "Who makes Test Business 1", ar: "" }, description: { en: "Meet the people behind the bags.", ar: "تعرّف على صانعي الحقائب." } } } } };
    const site = siteOf(data({ facts: { ...bilingual, offer: long }, settings: written }));
    // Arabic is the default and has no title of its own: the page's name, never the other language's text.
    expect(pageMeta(site, "about", "")).toMatchObject({ title: "إحنا مين | Test Business 1", description: "تعرّف على صانعي الحقائب." });
    expect(pageMeta(inLanguage(site, "en"), "about", "")).toMatchObject({ title: "Who makes Test Business 1", description: "Meet the people behind the bags." });
    // Not written: the page's name and the store's, and the offer cut at a word.
    const home = pageMeta(inLanguage(site, "en"), "home", "");
    expect(home.title).toBe("Test Business 1");
    expect(home.description!.length).toBeLessThanOrEqual(160);
    expect(home.description!.endsWith("…")).toBe(true);
    expect(pageMeta(inLanguage(site, "en"), "returns", "").title).toBe("Returns and refunds | Test Business 1");
  });

  it("has no picture for a file the store does not show", () => {
    const { picture } = viewProps(siteOf(data()), "home", "");
    expect(picture(null)).toBeNull();
    expect(picture(PHOTO)).toBeNull();
    expect(picture("constructor")).toBeNull();
  });

  it("says the platform's words in the store's language, and names the tab", () => {
    const en = siteOf(data());
    const ar = siteOf(data({ facts: { ...facts, defaultLanguage: "ar" } }));
    expect(viewProps(en, "home", "").text("nav.about")).toBe("About");
    expect(viewProps(ar, "home", "").text("nav.about")).toBe("إحنا مين");
    expect(pageTitle(en, "home")).toBe("Test Business 1");
    expect(pageTitle(en, "shipping")).toBe("Shipping and delivery | Test Business 1");
    expect(pageTitle(en, "notFound")).toBe("This page doesn't exist | Test Business 1");
    expect(pageTitle(ar, "contact")).toBe("كلمنا | Test Business 1");
  });
  it("hands the template the whole menu in the store's order: its pages, its products once it shows some, and its custom pages in the menu", () => {
    const pages = [
      { slug: "sale", title: { en: "Sale", ar: "" }, inMenu: true, listed: true, updatedAt: "2026-12-01T00:00:00.000Z" },
      { slug: "hidden", title: { en: "Hidden", ar: "" }, inMenu: false, listed: true, updatedAt: "2026-12-01T00:00:00.000Z" },
    ];
    const catalog = { open: true, productsHref: "/products", cartHref: null, accountHref: null, searchHref: "/search", featured: [], categories: [], list: null, product: null };
    const keys = (settings: object, open = true) => viewProps(siteOf(data({ settings: { ...defaultSettings(essential), ...settings } }), false, pages), "products", "", { catalog: { ...catalog, open } }).menu.map((item) => item.key);
    expect(keys({})).toEqual(["home", "products", "about", "contact", "page:sale"]);
    expect(keys({ site: { ...defaultSettings(essential).site, menu: ["page:sale", "products", "contact"] } })).toEqual(["page:sale", "products", "contact", "home", "about"]);
    expect(keys({}, false)).toEqual(["home", "about", "contact", "page:sale"]);
    const menu = viewProps(siteOf(data(), false, pages), "product", "/a-token", { catalog }).menu;
    expect(menu.find((item) => item.key === "products")).toEqual({ key: "products", label: "Products", href: "/products", current: true });
    expect(menu.find((item) => item.key === "page:sale")?.href).toBe("/a-token/pages/sale");
  });
});
