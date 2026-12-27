import { describe, expect, it } from "vitest";
import { essential } from "../essential/index.ts";
import { premiere } from "../premiere/index.ts";
import { withValue } from "./changes.ts";
import { fillTargets, pictureSlots, readFill, videoSlots } from "./fill.ts";
import { defaultSettings } from "./template.ts";

const defaults = defaultSettings(essential);
const FONTS = ["Cairo", "Almarai"];
const targets = fillTargets(essential, undefined, { fonts: FONTS });
const paths = targets.map((target) => target.path);

describe("what the fill action writes", () => {
  it("is the texts a note says come from the brief, and lists made of such texts", () => {
    expect(paths).toContain("home.hero.title");
    expect(paths).toContain("about.text");
    expect(targets.find((target) => target.path === "home.highlights.items")).toMatchObject({ kind: "list", items: [{ key: "title", kind: "text" }, { key: "text" }] });
    // An item's own fields are not targets: they are written with their list.
    expect(paths.some((path) => path.includes("[]"))).toBe(false);
  });

  it("is never a link, a picture, a video, or what is the merchant's to say: the policies, the social links, the menu", () => {
    for (const path of ["home.hero.button.to", "home.hero.picture", "home.hero.video", "site.social", "site.menu", "site.policies.returns", "site.policies.terms"]) expect(paths, path).not.toContain(path);
    for (const target of targets) expect(["brief", "designer"], target.path).toContain(essential.notes[target.path]?.source);
  });

  it("is also the layout choices a note leaves to the Web designer: which sections show and how one is laid out", () => {
    expect(targets.find((target) => target.path === "home.story.show")).toMatchObject({ kind: "toggle", group: "story" });
    expect(targets.find((target) => target.path === "home.hero.layout")).toMatchObject({ kind: "choice", options: ["split", "centered"] });
    for (const path of ["theme.corners", "header.showName", "home.products.show", "site.announcement.show", "site.announcement.text"]) expect(paths).toContain(path);
    const answer = { "home.story.show": false, "home.closing.show": "no", "home.hero.layout": "centered", "theme.corners": "round" };
    expect(readFill(essential, targets, answer, defaults, ["en"])).toEqual({ "home.story.show": false, "home.hero.layout": "centered", "theme.corners": "round" });
    expect(readFill(essential, targets, { "home.hero.layout": "sideways" }, defaults, ["en"])).toEqual({});
  });

  it("is the store's look, worked out from the brand kit: its colours, and its fonts from the list it is given (2026-12-22)", () => {
    expect(targets.find((target) => target.path === "theme.colors.main")).toMatchObject({ kind: "color", group: "look" });
    expect(targets.find((target) => target.path === "theme.headingFont")).toMatchObject({ kind: "font", options: FONTS });
    // With no list of fonts, no font is written.
    expect(fillTargets(essential).map((target) => target.path)).not.toContain("theme.headingFont");
    const answer = { "theme.colors.main": " #1f3b4d ", "theme.colors.accent": null, "theme.colors.background": "white", "theme.headingFont": "Cairo", "theme.bodyFont": "Comic Sans" };
    expect(readFill(essential, targets, answer, defaults, ["en"])).toEqual({ "theme.colors.main": "#1F3B4D", "theme.colors.accent": null, "theme.headingFont": "Cairo" });
  });

  it("says where a picture may be made, in the shape the template draws it", () => {
    // The product itself is never drawn where a template shows it in a film's place.
    expect(pictureSlots(premiere).map((slot) => slot.path)).not.toContain("home.hero.picture");
    expect(pictureSlots(essential).map((slot) => slot.path)).toEqual(["home.hero.picture", "home.story.picture", "about.picture"]);
    expect(pictureSlots(essential, "story")).toEqual([{ path: "home.story.picture", group: "story", note: essential.notes["home.story.picture"], ratio: [4, 3] }]);
    expect(pictureSlots(essential, "look")).toEqual([]);
  });

  it("asks for a film only where a template is drawn around one, never for any place a video may go", () => {
    expect(videoSlots(essential)).toEqual([]);
    expect(videoSlots(premiere).map(({ path, plan }) => [path, plan.shape, plan.scroll])).toEqual([
      ["home.film.video", "wide", true],
      ["home.film.phone", "tall", true],
    ]);
    expect(videoSlots(premiere, "story")).toEqual([]);
    // What the Videographer keeps of a note (the API's `VIDEO_NOTE_MAX`): a longer one would be cut. The top bar lies over every film.
    for (const { plan } of videoSlots(premiere)) {
      expect(plan.note.length).toBeLessThanOrEqual(300);
      expect(plan.note).toContain("top bar");
    }
    // Neither the film nor its place is ever written by the Web designer.
    expect(fillTargets(premiere).map((target) => target.path)).not.toContain("home.film.video");
  });

  it("can be one group's alone", () => {
    const hero = fillTargets(essential, "hero").map((target) => target.path);
    expect(hero).toContain("home.hero.title");
    expect(hero.every((path) => path.startsWith("home.hero."))).toBe(true);
    expect(fillTargets(essential, "look").every((target) => target.path.startsWith("theme."))).toBe(true);
    expect(fillTargets(essential, "policies")).toEqual([]);
    expect(fillTargets(essential, "no-such-group")).toEqual([]);
  });
});

describe("a model's answer", () => {
  it("becomes changes for the store's languages, and keeps the other language as it was", () => {
    const settings = withValue(defaults, "home.hero.title", { en: "Old title", ar: "عنوان قديم" }) as typeof defaults;
    const answer = { "home.hero.title": { en: "  Bags that last ", ar: "حقائب تدوم" }, "about.text": { en: "We make bags by hand." } };
    expect(readFill(essential, targets, answer, settings, ["en"])).toEqual({
      "home.hero.title": { en: "Bags that last", ar: "عنوان قديم" },
      "about.text": { en: "We make bags by hand.", ar: "" },
    });
    expect(readFill(essential, targets, answer, settings, ["en", "ar"])["home.hero.title"]).toEqual({ en: "Bags that last", ar: "حقائب تدوم" });
  });

  it("writes a list whole, with no more items than it may have and none that says nothing", () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ title: { en: `Reason ${String(index + 1)}` }, text: { en: "Because." } }));
    const list = targets.find((target) => target.path === "home.highlights.items")!;
    const changes = readFill(essential, targets, { "home.highlights.items": [{ title: { en: "" } }, "nothing", ...many] }, defaults, ["en"]);
    const items = changes["home.highlights.items"] as Array<{ title: { en: string; ar: string }; text: object }>;
    expect(list.max).toBeLessThan(12);
    expect(items).toHaveLength(list.max!);
    expect(items[0]).toEqual({ title: { en: "Reason 1", ar: "" }, text: { en: "Because.", ar: "" } });
  });

  it("is never trusted: a value that does not fit is left as it was, and nothing else is read", () => {
    const answer = {
      "home.hero.title": { en: "x".repeat(500) },
      "home.hero.text": "not an object",
      "home.story.title": { en: "" },
      "home.closing.title": { en: "Come by" },
      "home.highlights.items": { title: "not a list" },
      "theme.colors.main": "#00000",
      "site.policies.returns": { en: "Thirty days, no questions." },
      "home.hero.button.to": { kind: "url", url: "https://example.test" },
      "no.such.setting": { en: "Anything" },
    };
    expect(readFill(essential, targets, answer, defaults, ["en", "ar"])).toEqual({ "home.closing.title": { en: "Come by", ar: defaults.home.closing.title.ar } });
    for (const nothing of [null, "text", [], 4]) expect(readFill(essential, targets, nothing, defaults, ["en"])).toEqual({});
  });

  it("reads only the targets it is given", () => {
    const answer = { "home.hero.title": { en: "Bags that last" }, "about.title": { en: "Who we are" } };
    expect(Object.keys(readFill(essential, fillTargets(essential, "hero"), answer, defaults, ["en"]))).toEqual(["home.hero.title"]);
  });
});
