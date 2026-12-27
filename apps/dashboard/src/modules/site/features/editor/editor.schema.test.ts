import {
  defaultSettings,
  essential,
  type TemplateDefinition,
  withValue,
} from "@orvistra/templates";
import { describe, expect, it } from "vitest";
import {
  changesToSave,
  emptyItem,
  fieldsOf,
  isUntranslated,
  itemFields,
  itemTitle,
  moved,
  partsOf,
  problemCount,
  problemKey,
  problemsIn,
  type Settings,
  settingsToShow,
  untranslatedCount,
  warningsIn,
} from "./editor.schema";

const template = essential as unknown as TemplateDefinition<unknown>;
const defaults = defaultSettings(template) as Settings;
const group = (key: string) => template.groups.find((item) => item.key === key)!;
const list = template.fields.find((field) => field.path === "home.highlights.items")!;

describe("the list of groups", () => {
  it("lists each group once, by where it shows, in the template's order, and no empty part", () => {
    const parts = partsOf(template);
    expect(parts.map((part) => part.key)).toEqual(["home", "site", "pages"]);
    expect(parts[1]!.groups.map((item) => item.key)).toEqual(["look", "header", "menu", "announcement", "search"]);
    expect(parts.flatMap((part) => part.groups)).toHaveLength(template.groups.length);
    expect(partsOf({ groups: [group("look")] }).map((part) => part.key)).toEqual(["site"]);
  });
});

describe("a group's fields", () => {
  it("are the template's own, in its order, with a list's item fields kept for the list", () => {
    expect(fieldsOf(template, group("highlights")).map((field) => field.path)).toEqual([
      "home.highlights.show",
      "home.highlights.title",
      "home.highlights.items",
    ]);
    expect(itemFields(template, list).map((field) => [field.key, field.kind])).toEqual([
      ["title", "text"],
      ["text", "text"],
    ]);
    // Every field of the template is in exactly one group's inputs or one list's items.
    const shown = template.groups.flatMap((item) => fieldsOf(template, item));
    const inLists = shown
      .filter((field) => field.kind === "list")
      .flatMap((field) => itemFields(template, field));
    expect(shown.length + inLists.length).toBe(template.fields.length);
  });
});

describe("a list's items", () => {
  it("start empty, and the schema takes a new one", () => {
    const item = emptyItem(template, list);
    expect(item).toEqual({ title: { en: "", ar: "" }, text: { en: "", ar: "" } });
    expect(problemsIn(template, withValue(defaults, list.path, [item]))).toEqual([]);
  });

  it("are named by their title in the language being edited, then the other", () => {
    expect(itemTitle({ title: { en: " Made with care ", ar: "صُنع بعناية" } }, list, "en")).toBe(
      "Made with care",
    );
    expect(itemTitle({ title: { en: "", ar: "صُنع بعناية" } }, list, "en")).toBe("صُنع بعناية");
    expect(itemTitle({ title: { en: "", ar: "" } }, list, "ar")).toBe("");
    expect(itemTitle(null, list, "en")).toBe("");
  });

  it("of a kind with a set of choices start at the first, with an empty address, and are named by the choice", () => {
    const social = template.fields.find((field) => field.path === "site.social")!;
    expect(emptyItem(template, social)).toEqual({ network: "instagram", url: "" });
    const network = itemFields(template, social).find((field) => field.key === "network");
    expect(itemTitle({ network: "tiktok", url: "" }, social, "ar", network, "en")).toBe("TikTok");
    expect(itemTitle({ network: "somewhere-new", url: "" }, social, "en", network)).toBe(
      "somewhere-new",
    );
  });

  it("move one place, and stay when there is nowhere to go", () => {
    expect(moved(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moved(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moved(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });
});

describe("a store with two languages", () => {
  it("counts a text written in the main language and not in the one being edited, a list's items included", () => {
    expect(isUntranslated({ en: "Bags", ar: "" }, "ar", "en")).toBe(true);
    expect(isUntranslated({ en: "Bags", ar: " " }, "ar", "en")).toBe(true);
    expect(isUntranslated({ en: "Bags", ar: "حقائب" }, "ar", "en")).toBe(false);
    // Empty in both: the template's own words are shown, in each language.
    expect(isUntranslated({ en: "", ar: "" }, "ar", "en")).toBe(false);
    // The main language is never "missing".
    expect(isUntranslated({ en: "", ar: "حقائب" }, "ar", "ar")).toBe(false);
    expect(isUntranslated("Cairo", "ar", "en")).toBe(false);

    let settings = withValue(defaults, "home.hero.title", { en: "Bags that last", ar: "" });
    settings = withValue(settings, list.path, [
      { title: { en: "Made with care", ar: "" }, text: { en: "By hand.", ar: "يدويًا." } },
    ]);
    expect(untranslatedCount(template, group("hero"), settings, "ar", "en")).toBe(1);
    expect(untranslatedCount(template, group("highlights"), settings, "ar", "en")).toBe(1);
    expect(untranslatedCount(template, group("hero"), settings, "en", "en")).toBe(0);
    expect(untranslatedCount(template, group("look"), settings, "ar", "en")).toBe(0);
  });
});

describe("what the template warns about", () => {
  const facts = {
    name: "Test Business 1",
    offer: null,
    country: "EG",
    languages: ["en" as const],
    defaultLanguage: "en" as const,
    logo: { main: null, dark: null },
    colors: { main: null, accent: null, background: "#FFFFFF", text: null },
    fonts: { heading: null, body: null },
    channels: [],
  };

  it("is said under its field as a text of its own, and never while a setting has a problem", () => {
    const hard = withValue(defaults, "theme.colors.text", "#EEEEEE");
    expect(warningsIn(template, defaults, facts, [])).toEqual({});
    expect(warningsIn(template, hard, facts, [])).toEqual({
      "theme.colors.text": "site.editor.warning.text_hard_to_read",
    });
    expect(
      warningsIn(template, hard, facts, [{ path: "home.hero.title", rule: "too_long" }]),
    ).toEqual({});
    // A rule this page does not know yet, a template with nothing to say, and one that cannot read the settings.
    expect(
      warningsIn(
        { ...template, checks: () => [{ path: "theme.corners", rule: "new_rule" }] },
        defaults,
        facts,
        [],
      ),
    ).toEqual({ "theme.corners": "site.editor.warning.other" });
    expect(warningsIn({ ...template, checks: undefined }, hard, facts, [])).toEqual({});
    expect(
      warningsIn(
        {
          ...template,
          checks: () => {
            throw new Error("unreadable");
          },
        },
        hard,
        facts,
        [],
      ),
    ).toEqual({});
  });
});

describe("what is saved and what is shown", () => {
  const long = withValue(
    withValue(defaults, "home.hero.title", { en: "x".repeat(81), ar: "" }),
    "footer.note",
    { en: "Made in a test.", ar: "" },
  );

  it("finds a problem by its field, and counts it on its group", () => {
    const problems = problemsIn(template, long);
    expect(problems).toEqual([{ path: "home.hero.title", rule: "too_long" }]);
    expect(problemCount(template, group("hero"), problems)).toBe(1);
    expect(problemCount(template, group("header"), problems)).toBe(0);
    expect(problemsIn(template, defaults)).toEqual([]);
  });

  it("sends what changed, never a field with a problem or one the API refused as it is", () => {
    const problems = problemsIn(template, long);
    expect(changesToSave(template, defaults, long, problems, {})).toEqual({
      "footer.note": { en: "Made in a test.", ar: "" },
    });
    const refused = { "footer.note": JSON.stringify({ en: "Made in a test.", ar: "" }) };
    expect(changesToSave(template, defaults, long, problems, refused)).toEqual({});
    // Edited again, it is sent again.
    const again = withValue(long, "footer.note", { en: "Made in a test!", ar: "" });
    expect(changesToSave(template, defaults, again, problems, refused)).toEqual({
      "footer.note": { en: "Made in a test!", ar: "" },
    });
    expect(changesToSave(template, defaults, defaults, [], {})).toEqual({});
  });

  it("shows the preview what reads: a field with a problem as it was last saved", () => {
    const shown = settingsToShow(template, defaults, long, problemsIn(template, long)) as {
      home: { hero: { title: unknown } };
      footer: { note: unknown };
    };
    expect(shown.home.hero.title).toEqual({ en: "", ar: "" });
    expect(shown.footer.note).toEqual({ en: "Made in a test.", ar: "" });
    expect(settingsToShow(template, defaults, defaults, [])).toBe(defaults);
  });

  it("has a text for every refusal, and a general one for a rule it does not know", () => {
    expect(problemKey("too_long")).toBe("site.editor.problem.too_long");
    expect(problemKey("not_a_picture")).toBe("site.editor.problem.not_a_picture");
    expect(problemKey("not_a_video")).toBe("site.editor.problem.not_a_video");
    expect(problemKey("something_new")).toBe("site.editor.problem.invalid");
    expect(problemKey("constructor")).toBe("site.editor.problem.invalid");
  });
});
