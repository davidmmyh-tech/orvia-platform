import { describe, expect, it } from "vitest";
import { applyChanges, changeableFields, changesBetween, defaultSettings, essential, readEditorMessage, readPreviewMessage, valueAt, withValue } from "../index.ts";

const defaults = defaultSettings(essential);
const applied = (changes: Record<string, unknown>) => applyChanges(essential, defaults, changes);

describe("applyChanges", () => {
  it("replaces each named field whole and leaves the rest as it was", () => {
    const result = applied({ "home.hero.title": { en: "Bags that last", ar: "" }, "theme.colors.main": "#0A7F5B", "home.highlights.show": false });
    if (!("settings" in result)) throw new Error("refused");
    expect(result.settings.home.hero.title).toEqual({ en: "Bags that last", ar: "" });
    expect(result.settings.theme.colors.main).toBe("#0A7F5B");
    expect(result.settings.home.highlights.show).toBe(false);
    expect(result.settings.home.highlights.items).toEqual(defaults.home.highlights.items);
    expect(result.settings.about).toEqual(defaults.about);
    // The settings handed in are not touched.
    expect(defaults.home.highlights.show).toBe(true);
  });

  it("takes a list whole, and a link whole", () => {
    const result = applied({ "home.highlights.items": [{ title: { en: "One", ar: "" }, text: { en: "", ar: "" } }], "home.hero.button.to": { kind: "url", url: "https://example.test/shop" } });
    if (!("settings" in result)) throw new Error("refused");
    expect(result.settings.home.highlights.items).toHaveLength(1);
    expect(result.settings.home.hero.button.to).toEqual({ kind: "url", url: "https://example.test/shop" });
  });

  it("refuses a path that is no field, a list's item by itself, and a name that is no setting", () => {
    for (const path of ["home.hero", "nothing.here", "home.highlights.items[].title", "__proto__.polluted", "theme.constructor"]) {
      expect(applied({ [path]: "x" }), path).toEqual({ problems: [{ path, rule: "unknown_setting" }] });
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("says what is wrong under the field it belongs to, and applies nothing", () => {
    expect(applied({ "home.hero.title": { en: "x".repeat(81), ar: "" } })).toEqual({ problems: [{ path: "home.hero.title", rule: "too_long" }] });
    expect(applied({ "theme.colors.main": "green", "home.hero.title": { en: "Fine", ar: "" } })).toEqual({ problems: [{ path: "theme.colors.main", rule: "invalid" }] });
    expect(applied({ "home.hero.button.to": { kind: "url", url: "javascript:alert(1)" } })).toEqual({ problems: [{ path: "home.hero.button.to", rule: "invalid" }] });
    expect(applied({ "home.hero.picture": "/etc/passwd" })).toEqual({ problems: [{ path: "home.hero.picture", rule: "invalid" }] });
    const point = { title: { en: "One", ar: "" }, text: { en: "", ar: "" } };
    expect(applied({ "home.highlights.items": Array.from({ length: 7 }, () => point) })).toEqual({ problems: [{ path: "home.highlights.items", rule: "too_many" }] });
    // Inside a list's item: reported under the list, which is what changes.
    expect(applied({ "home.highlights.items": [{ ...point, title: { en: "x".repeat(81), ar: "" } }] })).toEqual({ problems: [{ path: "home.highlights.items", rule: "too_long" }] });
  });
});

describe("paths and differences", () => {
  it("reads and writes a value by its path without changing the original", () => {
    expect(valueAt(defaults, "home.hero.layout")).toBe("split");
    expect(valueAt(defaults, "home.nothing.here")).toBeUndefined();
    const next = withValue(defaults, "home.hero.layout", "centered");
    expect(valueAt(next, "home.hero.layout")).toBe("centered");
    expect(defaults.home.hero.layout).toBe("split");
  });

  it("finds the fields that differ, each with its whole new value", () => {
    const next = withValue(withValue(defaults, "home.hero.title", { en: "New", ar: "" }), "home.highlights.items", []);
    expect(changesBetween(essential, defaults, next)).toEqual({ "home.hero.title": { en: "New", ar: "" }, "home.highlights.items": [] });
    expect(changesBetween(essential, defaults, defaults)).toEqual({});
    expect(changeableFields(essential).some((field) => field.path.includes("[]"))).toBe(false);
  });
});

describe("messages between the editor and the preview", () => {
  it("reads what the editor sends and nothing else", () => {
    const message = { source: "orvistra-editor", type: "settings", template: "essential", version: 1, settings: defaults, pictures: { "00000000-0000-4000-8000-0000000000f1": { width: 10, height: null } } };
    expect(readEditorMessage(message)).toEqual(message);
    expect(readEditorMessage({ source: "orvistra-editor", type: "show", page: "about" })).toEqual({ source: "orvistra-editor", type: "show", page: "about" });
    // A page, a language, or both; what is neither is dropped, and a message with neither is no message.
    expect(readEditorMessage({ source: "orvistra-editor", type: "show", language: "ar", page: "nowhere" })).toEqual({ source: "orvistra-editor", type: "show", language: "ar" });
    expect(readEditorMessage({ source: "orvistra-editor", type: "show", language: "fr" })).toBeNull();
    // A video's facts are read part by part: one that does not read is left out, and a copy is never named by a message.
    const VIDEO = "00000000-0000-4000-8000-0000000000f2";
    const video = { width: 720, height: 1280, durationMs: 10_000, poster: { width: 270, height: 480 } };
    expect(readEditorMessage({ ...message, videos: { [VIDEO]: { ...video, copies: { version: "v1", names: ["video.mp4"] } }, "../x": video, "00000000-0000-4000-8000-0000000000f3": { ...video, width: "720" } } })).toEqual({ ...message, videos: { [VIDEO]: video } });
    for (const bad of [null, "settings", { ...message, source: "someone" }, { ...message, version: "1" }, { ...message, pictures: { "00000000-0000-4000-8000-0000000000f1": { width: "10", height: 1 } } }, { ...message, pictures: { "../x": { width: 10, height: 1 } } }, { source: "orvistra-editor", type: "show", page: "admin" }]) {
      expect(readEditorMessage(bad)).toBeNull();
    }
  });

  it("reads an editor asking for any page a preview can show", () => {
    expect(readEditorMessage({ source: "orvistra-editor", type: "show", page: "checkout" })).toEqual({ source: "orvistra-editor", type: "show", page: "checkout" });
    expect(readEditorMessage({ source: "orvistra-editor", type: "show", page: "order" })).toBeNull();
  });

  it("reads a preview saying it is ready", () => {
    expect(readPreviewMessage({ source: "orvistra-preview", type: "ready", page: "notFound", language: "ar" })).toEqual({ source: "orvistra-preview", type: "ready", page: "notFound", language: "ar", places: [] });
    // The pages it can show: only places, in their own order, whatever else is sent.
    expect(readPreviewMessage({ source: "orvistra-preview", type: "ready", page: "cart", language: "en", places: ["cart", "x", "home", 3] })).toEqual({ source: "orvistra-preview", type: "ready", page: "cart", language: "en", places: ["home", "cart"] });
    expect(readPreviewMessage({ source: "orvistra-preview", type: "ready", page: "x", language: "en" })).toBeNull();
    expect(readPreviewMessage({ source: "orvistra-preview", type: "ready", page: "home" })).toBeNull();
    expect(readPreviewMessage({ source: "orvistra-editor", type: "ready", page: "home", language: "en" })).toBeNull();
  });
});
