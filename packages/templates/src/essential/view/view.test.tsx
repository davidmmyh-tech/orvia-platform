import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultSettings, type Language, PAGE_KEYS, type PageKey, pagePath, readSettings, type StoreFacts, templates } from "../../index.ts";
import { type StoreTextKey, type ViewProps, views } from "../../view.ts";
import type { EssentialSettings } from "../schema.ts";

const LOGO = "00000000-0000-4000-8000-0000000000f1";
const PHOTO = "00000000-0000-4000-8000-0000000000f2";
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

function render(page: PageKey | "notFound", change: { settings?: unknown; facts?: Partial<StoreFacts>; language?: Language; files?: string[]; alternates?: ViewProps<EssentialSettings>["alternates"] } = {}): string {
  const settings = change.settings ? readSettings(templates.essential, change.settings, 1)! : defaultSettings(templates.essential);
  const files = new Set(change.files ?? []);
  const props: ViewProps<EssentialSettings> = {
    settings,
    facts: { ...facts, ...change.facts },
    language: change.language ?? "en",
    page,
    alternates: change.alternates ?? [],
    href: (to) => (typeof to === "string" ? pagePath(to) : to.kind === "page" ? pagePath(to.page) : to.url),
    picture: (id) => (id && files.has(id) ? { src: `/media/${id}`, width: 1200, height: 900 } : null),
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

  it("reads in the page's language, and in the default language where a text is not written", () => {
    const html = render("home", { language: "ar", settings: { home: { hero: { title: { en: "Linen, made slowly" } } } }, facts: { languages: ["en", "ar"] } });
    expect(html).toContain("لماذا نحن");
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
});
