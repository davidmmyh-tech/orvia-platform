import { describe, expect, it } from "vitest";
import { defaultSettings, essential, SEO_PAGES, SITE_BOUNDS, withValue } from "../index.ts";
import { clipText, seoOf } from "./seo.ts";

describe("what a page says of itself to a search engine", () => {
  const defaults = defaultSettings(essential);

  it("is found by the field's mark, in the page's language, then the store's default one", () => {
    let settings: unknown = withValue(defaults, "site.seo.about.title", { en: "About Test Business 1", ar: "" });
    settings = withValue(settings, "site.seo.about.description", { en: "Who makes the bags.", ar: "من يصنع الحقائب." });
    expect(seoOf(essential, settings, "about", "en", "en")).toEqual({ title: "About Test Business 1", description: "Who makes the bags." });
    expect(seoOf(essential, settings, "about", "ar", "en")).toEqual({ title: "About Test Business 1", description: "من يصنع الحقائب." });
    // Not written, and a page with no such setting: empty, for the caller's own fallback.
    expect(seoOf(essential, settings, "home", "en", "en")).toEqual({ title: "", description: "" });
    expect(seoOf(essential, settings, "returns", "en", "en")).toEqual({ title: "", description: "" });
  });

  it("every page a merchant may write has both settings, each once, within the bounds a search result shows", () => {
    for (const page of SEO_PAGES) {
      for (const part of ["title", "description"] as const) {
        const marked = essential.fields.filter((field) => field.seo?.page === page && field.seo.part === part);
        expect(marked).toHaveLength(1);
        expect(marked[0]!.max).toBe(part === "title" ? SITE_BOUNDS.seoTitle : SITE_BOUNDS.seoDescription);
        expect(essential.notes[marked[0]!.path]?.source).toBe("brief");
      }
    }
  });

  it("cuts a long fact at a word, and leaves a text that fits alone", () => {
    expect(clipText("Handmade leather bags", 160)).toBe("Handmade leather bags");
    expect(clipText("  Handmade   leather\nbags ", 160)).toBe("Handmade leather bags");
    const long = "Handmade leather bags, stitched one at a time in a small workshop in Cairo, ".repeat(4);
    const cut = clipText(long, 160);
    expect(cut.length).toBeLessThanOrEqual(160);
    expect(cut.endsWith("…")).toBe(true);
    expect(long.startsWith(cut.slice(0, -1))).toBe(true);
    expect(/[\s,]…$/.test(cut)).toBe(false);
    // One word longer than the bound is cut where it must be.
    expect(clipText("x".repeat(200), 50)).toHaveLength(50);
  });
});
