import { describe, expect, it } from "vitest";
import { defaultSettings, FIELD_KINDS, isTemplateKey, LANGUAGES, modelsIn, pageOfPath, pagePath, PAGE_KEYS, picturesIn, readSettings, settingPaths, type TemplateDefinition, templates, textIn, VIDEO_PLAN_BOUNDS, videosIn } from "./index.ts";
import { missingPolicies, readSiteContent, siteSchema, socialOffers } from "./kit/site-content.ts";
import { languagePrefix, splitLanguage } from "./kit/localized.ts";
import { contrast, readableOn, resolveTheme, themeChecks, themeSchema, themeVars } from "./kit/theme.ts";

const FILE = "00000000-0000-4000-8000-0000000000f1";
const all = Object.values(templates) as unknown as TemplateDefinition<Record<string, unknown>>[];

/** A list that is empty by default shows no item to walk: give every list one, from its fields. */
function withListItems(template: TemplateDefinition<Record<string, unknown>>): unknown {
  const settings = structuredClone(defaultSettings(template));
  for (const field of template.fields.filter((item) => item.kind === "list")) {
    const parts = field.path.split(".");
    const holder = parts.slice(0, -1).reduce<Record<string, unknown>>((at, part) => at[part] as Record<string, unknown>, settings);
    const list = holder[parts.at(-1)!] as unknown[];
    if (list.length === 0) list.push(Object.fromEntries(template.fields.filter((item) => item.path.startsWith(`${field.path}[].`)).map((item) => [item.path.split("[].")[1], { en: "", ar: "" }])));
  }
  return settings;
}

describe.each(all)("template $key", (template) => {
  it("has a field and an AI note for every setting, and none for a setting that is not there", () => {
    const paths = settingPaths(withListItems(template)).sort();
    expect(template.fields.map((field) => field.path).sort()).toEqual(paths);
    expect(Object.keys(template.notes).sort()).toEqual(paths);
  });

  it("plans its films in words the Videographer is given whole: what each moment shows, and where the page writes (videos.md)", () => {
    for (const [path, { video: plan }] of Object.entries(template.notes)) {
      if (!plan) continue;
      expect(template.fields.find((field) => field.path === path)?.kind, path).toBe("video");
      expect(plan.scenes.length, path).toBeGreaterThan(0);
      expect(plan.scenes.length, path).toBeLessThanOrEqual(VIDEO_PLAN_BOUNDS.scenes);
      for (const scene of plan.scenes) {
        expect(scene.trim(), path).toBe(scene);
        expect(scene.length, scene).toBeGreaterThan(40);
        expect(scene.length, scene).toBeLessThanOrEqual(VIDEO_PLAN_BOUNDS.scene);
      }
      expect(plan.note.length, path).toBeGreaterThan(40);
      expect(plan.note.length, path).toBeLessThanOrEqual(VIDEO_PLAN_BOUNDS.note);
    }
  });

  it("gives every field a known kind, a group that exists and a label in both languages", () => {
    const groups = new Set(template.groups.map((group) => group.key));
    for (const field of template.fields) {
      expect(FIELD_KINDS, field.path).toContain(field.kind);
      expect(groups.has(field.group), field.path).toBe(true);
      for (const language of LANGUAGES) expect(field.label[language], field.path).not.toBe("");
      if (field.kind === "choice") expect(field.options?.length, field.path).toBeGreaterThan(1);
      if (field.kind === "list") expect(template.fields.some((item) => item.path === `${field.path}[].${field.itemTitle ?? ""}`), field.path).toBe(true);
    }
    for (const group of template.groups) expect(template.fields.some((field) => field.group === group.key), group.key).toBe(true);
  });

  it("reads nothing as its defaults, and its defaults as themselves", () => {
    const defaults = defaultSettings(template);
    expect(readSettings(template, {}, template.version)).toEqual(defaults);
    expect(readSettings(template, defaults, template.version)).toEqual(defaults);
  });

  it("refuses what it cannot read: a newer version, a version that never was, a broken value", () => {
    expect(readSettings(template, {}, template.version + 1)).toBeNull();
    expect(readSettings(template, {}, 0)).toBeNull();
    expect(readSettings(template, { theme: { corners: "pointy" } }, template.version)).toBeNull();
    expect(readSettings(template, { theme: { colors: { main: "red" } } }, template.version)).toBeNull();
  });

  it("has a migration for every version before its own", () => {
    for (let version = 1; version < template.version; version += 1) expect(template.migrations[version], `from version ${String(version)}`).toBeTypeOf("function");
  });
});

describe("showcase", () => {
  it("names its 3D model apart from its pictures, so each is checked as what it is", () => {
    const MODEL = "22222222-2222-4222-8222-222222222222";
    const read = readSettings(templates.showcase, { home: { hero: { picture: FILE, model: MODEL } } }, 1);
    expect(picturesIn(templates.showcase, read)).toEqual([FILE]);
    expect(modelsIn(templates.showcase, read)).toEqual([MODEL]);
    expect(modelsIn(templates.essential, defaultSettings(templates.essential))).toEqual([]);
  });

  it("takes a file's id for its model, never an address", () => {
    expect(readSettings(templates.showcase, { home: { hero: { model: "https://example.test/model.glb" } } }, 1)).toBeNull();
  });
});

describe("essential", () => {
  it("keeps what the merchant wrote, trims it, and upper-cases colours", () => {
    const read = readSettings(templates.essential, { theme: { colors: { main: "#0a7f5b" } }, home: { hero: { title: { en: "  Linen, made slowly  " }, picture: FILE } } }, 1);
    expect(read?.theme.colors.main).toBe("#0A7F5B");
    expect(read?.home.hero.title).toEqual({ en: "Linen, made slowly", ar: "" });
    expect(read?.home.hero.button.to).toEqual({ kind: "page", page: "contact" });
    expect(picturesIn(templates.essential, read)).toEqual([FILE]);
  });

  it("names its video apart from its pictures and models, so each is checked as what it is", () => {
    const VIDEO = "33333333-3333-4333-8333-333333333333";
    const read = readSettings(templates.essential, { home: { hero: { picture: FILE, video: VIDEO } } }, 1);
    expect(picturesIn(templates.essential, read)).toEqual([FILE]);
    expect(videosIn(templates.essential, read)).toEqual([VIDEO]);
    expect(modelsIn(templates.essential, read)).toEqual([]);
    expect(videosIn(templates.essential, defaultSettings(templates.essential))).toEqual([]);
    expect(videosIn(templates.showcase, defaultSettings(templates.showcase))).toEqual([]);
  });

  it("takes a file's id for its video, never an address", () => {
    expect(readSettings(templates.essential, { home: { hero: { video: "https://example.test/video.mp4" } } }, 1)).toBeNull();
    expect(readSettings(templates.essential, { home: { hero: { video: "/media/33333333-3333-4333-8333-333333333333/video" } } }, 1)).toBeNull();
  });

  it("takes a link only to one of the store's pages or a safe address", () => {
    const withLink = (to: unknown) => readSettings(templates.essential, { home: { hero: { button: { to } } } }, 1);
    expect(withLink({ kind: "url", url: "https://example.test/shop" })).not.toBeNull();
    expect(withLink({ kind: "url", url: "mailto:hello@example.test" })).not.toBeNull();
    expect(withLink({ kind: "url", url: "javascript:alert(1)" })).toBeNull();
    expect(withLink({ kind: "url", url: "http://example.test" })).toBeNull();
    expect(withLink({ kind: "page", page: "admin" })).toBeNull();
  });
});

describe("pages", () => {
  it("gives every page one address, and finds the page of an address", () => {
    for (const page of PAGE_KEYS) expect(pageOfPath(pagePath(page))).toBe(page);
    expect(pageOfPath("/about/")).toBe("about");
    expect(pageOfPath("/policies/returns")).toBe("returns");
    expect(pageOfPath("/policies")).toBeNull();
    expect(pageOfPath("/About")).toBeNull();
    expect(pageOfPath("/nothing-here")).toBeNull();
  });
});

describe("texts", () => {
  it("shows the page's language, then the store's default language, then nothing", () => {
    expect(textIn({ en: "Hello", ar: "مرحبا" }, "ar", "en")).toBe("مرحبا");
    expect(textIn({ en: "Hello", ar: "" }, "ar", "en")).toBe("Hello");
    expect(textIn({ en: "", ar: "" }, "ar", "en")).toBe("");
    expect(textIn(undefined, "en", "en")).toBe("");
  });
});

describe("theme", () => {
  const none = { colors: { main: null, accent: null, background: null, text: null }, fonts: { heading: null, body: null } };

  it("is the merchant's choice, then the brand kit's, then neutral", () => {
    const kit = { colors: { ...none.colors, main: "#0A7F5B", background: "#FAF7F2" }, fonts: { heading: "Cairo", body: null } };
    const theme = resolveTheme(themeSchema.parse({ colors: { background: "#ffffff" }, bodyFont: "Tajawal" }), kit);
    expect(theme.colors).toEqual({ main: "#0A7F5B", accent: "#0A7F5B", background: "#FFFFFF", text: "#1F1F1F" });
    expect(theme).toMatchObject({ headingFont: "Cairo", bodyFont: "Tajawal", corners: "soft" });
    expect(resolveTheme(themeSchema.parse({}), none).colors).toEqual({ main: "#1F1F1F", accent: "#1F1F1F", background: "#FFFFFF", text: "#1F1F1F" });
  });

  it("puts readable text on a filled colour", () => {
    expect(readableOn("#0A7F5B")).toBe("#FFFFFF");
    expect(readableOn("#FFE066")).toBe("#111111");
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    const theme = resolveTheme(themeSchema.parse({ colors: { main: "#FFE066" } }), none);
    expect(contrast(theme.colors.main, theme.onMain)).toBeGreaterThanOrEqual(4.5);
  });

  it("draws text that reads, whatever was chosen, and says which choice is hard to read", () => {
    const pale = themeSchema.parse({ colors: { text: "#DDDDDD", background: "#FFFFFF", main: "#FFF4C2" } });
    const theme = resolveTheme(pale, none);
    expect(contrast(theme.colors.text, theme.colors.background)).toBeGreaterThanOrEqual(4.5);
    // A main colour too pale for a link: links take the text's colour; buttons keep it, with text that reads on it.
    expect(theme.link).toBe(theme.colors.text);
    expect(theme.colors.main).toBe("#FFF4C2");
    expect(themeChecks(pale, none)).toEqual([
      { path: "theme.colors.text", rule: "text_hard_to_read" },
      { path: "theme.colors.main", rule: "main_hard_to_see" },
    ]);
    // The brand kit's colours are checked like the store's own; a palette that reads says nothing.
    expect(themeChecks(themeSchema.parse({}), { ...none, colors: { ...none.colors, text: "#EEEEEE" } })).toEqual([{ path: "theme.colors.text", rule: "text_hard_to_read" }]);
    expect(themeChecks(themeSchema.parse({ colors: { main: "#0A7F5B" } }), none)).toEqual([]);
    expect(resolveTheme(themeSchema.parse({ colors: { main: "#0A7F5B" } }), none).link).toBe("#0A7F5B");
  });

  it("writes a font's name into the page only when it is a plain name", () => {
    const vars = (headingFont: string) => themeVars(resolveTheme(themeSchema.parse({ headingFont }), none));
    expect(vars("Noto Kufi Arabic")["--s-font-heading"]).toMatch(/^"Noto Kufi Arabic", /);
    expect(vars('x"; background: url(https://example.test)')["--s-font-heading"]).not.toContain("url(");
  });
});

describe("a store's languages in its addresses", () => {
  it("puts the default language at the root and the other under its code", () => {
    expect(languagePrefix("en", "en")).toBe("");
    expect(languagePrefix("ar", "en")).toBe("/ar");
    expect(languagePrefix("en", "ar")).toBe("/en");
    expect(splitLanguage("/ar/about")).toEqual({ language: "ar", rest: "/about" });
    expect(splitLanguage("/en")).toEqual({ language: "en", rest: "/" });
    expect(splitLanguage("/about")).toEqual({ language: null, rest: "/about" });
    // A page whose name only starts like a language is not one.
    expect(splitLanguage("/arabic")).toEqual({ language: null, rest: "/arabic" });
    expect(splitLanguage("/")).toEqual({ language: null, rest: "/" });
  });
});

describe("what every store's site has", () => {
  it("starts with no line, no links and no policy, and reads broken content as that", () => {
    const empty = siteSchema.parse({});
    expect(empty.announcement.show).toBe(false);
    expect(empty.social).toEqual([]);
    expect(readSiteContent(null)).toEqual(empty);
    expect(readSiteContent({ social: "everywhere" })).toEqual(empty);
    expect(readSiteContent({ policies: { returns: { en: " 14 days " } } }).policies.returns).toEqual({ en: "14 days", ar: "" });
  });

  it("takes a social link only to an https address", () => {
    const link = (url: string) => siteSchema.safeParse({ social: [{ network: "instagram", url }] }).success;
    expect(link("https://www.instagram.com/test-business-1")).toBe(true);
    for (const bad of ["http://www.instagram.com/x", "javascript:alert(1)", "instagram.com/x", "https://", "https://a b.test/x"]) expect(link(bad), bad).toBe(false);
    expect(siteSchema.safeParse({ social: [{ network: "somewhere", url: "https://example.test/x" }] }).success).toBe(false);
  });

  it("names the policies not written in the store's default language", () => {
    const site = siteSchema.parse({ policies: { returns: { en: "14 days" }, shipping: { ar: "خلال أسبوع" }, privacy: { en: "   " } } });
    expect(missingPolicies(site, "en")).toEqual(["shipping", "privacy", "terms"]);
    expect(missingPolicies(site, "ar")).toEqual(["returns", "privacy", "terms"]);
  });

  it("offers links from where the brief says the business is found, once each and only what is not listed", () => {
    const channels = [
      { channel: "instagram", handle: "@test.business_1" },
      { channel: "facebook", handle: "https://www.facebook.com/test-business-1" },
      { channel: "whatsapp_business", handle: "+20 100 000 0000" },
      { channel: "linkedin", handle: "Test Business 1" },
      { channel: "website", handle: "https://example.test" },
      { channel: "tiktok", handle: "test business" },
    ];
    expect(socialOffers(channels, [])).toEqual([
      { network: "instagram", url: "https://www.instagram.com/test.business_1" },
      { network: "facebook", url: "https://www.facebook.com/test-business-1" },
      { network: "whatsapp", url: "https://wa.me/201000000000" },
    ]);
    expect(socialOffers(channels, [{ network: "instagram", url: "https://www.instagram.com/another" }]).map((link) => link.network)).toEqual(["facebook", "whatsapp"]);
    // Every offer is a link the schema takes.
    expect(siteSchema.safeParse({ social: socialOffers(channels, []) }).success).toBe(true);
  });
});

describe("the registry", () => {
  it("knows its templates by key", () => {
    for (const [key, template] of Object.entries(templates)) expect(template.key).toBe(key);
    expect(isTemplateKey("showcase")).toBe(true);
    expect(isTemplateKey("shelf")).toBe(false);
    expect(isTemplateKey("toString")).toBe(false);
    expect(isTemplateKey("nothing")).toBe(false);
  });
});
