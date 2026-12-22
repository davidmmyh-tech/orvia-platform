import { describe, expect, it } from "vitest";
import { carriedSettings, changeableFields, defaultSettings, readSettings, templates } from "../index.ts";

const FILE = "00000000-0000-4000-8000-0000000000f1";
const { essential, showcase } = templates;
const made = readSettings(
  essential,
  {
    theme: { colors: { main: "#0A7F5B" }, corners: "round" },
    header: { showName: false },
    home: { hero: { title: { en: "Bags that last", ar: "شنط بتعيش" }, picture: FILE, layout: "centered" }, closing: { title: { en: "Only here" } } },
    about: { text: { en: "Since the first bag." } },
    site: { policies: { returns: { en: "14 days" } } },
  },
  1,
)!;

/** docs/features/sites/templates.md, "Changing template" */
describe("what a store takes with it to another template", () => {
  it("is what the person made their own where both have a place for it", () => {
    const carried = carriedSettings(essential, made, showcase);
    expect(carried.home.hero).toEqual({ ...defaultSettings(showcase).home.hero, title: { en: "Bags that last", ar: "شنط بتعيش" }, picture: FILE });
    expect(carried.theme).toEqual(made.theme);
    expect(carried.header.showName).toBe(false);
    expect(carried.about.text.en).toBe("Since the first bag.");
    // The rest is the new template's own.
    expect(carried.home.questions).toEqual(defaultSettings(showcase).home.questions);
    expect(JSON.stringify(carried)).not.toContain("Only here");
    // Kept with the store, not carried between templates.
    expect(carried.site).toEqual(defaultSettings(showcase).site);
  });

  it("goes the other way too, and nothing made is the new template's defaults", () => {
    const back = carriedSettings(showcase, carriedSettings(essential, made, showcase), essential);
    expect(back.home.hero.title).toEqual(made.home.hero.title);
    expect(back.home.highlights).toEqual(defaultSettings(essential).home.highlights);
    expect(carriedSettings(essential, defaultSettings(essential), showcase)).toEqual(defaultSettings(showcase));
  });

  // A field two templates share holds the same thing: what one takes the other takes, or the words would be lost on the way.
  it("is taken whole: two templates that share a setting agree on its kind and its length", () => {
    const seen = new Map<string, { kind: string; max: number | undefined }>();
    for (const template of Object.values(templates))
      for (const { path, kind, max } of changeableFields(template)) {
        const before = seen.get(path);
        if (before) expect({ kind, max }, path).toEqual(before);
        else seen.set(path, { kind, max });
      }
  });
});
