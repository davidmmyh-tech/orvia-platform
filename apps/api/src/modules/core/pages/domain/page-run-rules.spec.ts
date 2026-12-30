import { describeUses, templates } from "@orvistra/templates";
import { PAGE_CRAFT, PAGE_KINDS_NOTE, pageKindNote, ROLES } from "@/modules/core/team/team.module";
import { isRunLost, PAGE_PICTURES_MAX, PAGE_RUN_STUCK_MINUTES, type PageChoices, pageRequest, pageRunErrorOf, pagesNote, pageSystemTurn, readPages } from "./page-run-rules";

const ID = "11111111-1111-4111-8111-111111111111";
const CATEGORY = "22222222-2222-4222-8222-222222222222";
const choices: PageChoices = { products: [{ id: ID, name: "Classic tote" }], categories: [{ id: CATEGORY, name: "Bags / حقائب" }], discounts: [], chat: false };

/** docs/features/sites/custom-pages.md */
describe("asking the Web designer for a page", () => {
  it("always gives the store's own template's instructions, what the store has with it, then the brief", () => {
    for (const { customPage, uses } of Object.values(templates)) {
      const { role, content } = pageSystemTurn(customPage.instructions, "[Brief]\nHandmade bags", describeUses(uses));
      expect(content).toContain(`[What the store has]\n${describeUses(uses)}`);
      expect(role).toBe("system");
      expect(content.startsWith(ROLES.web.instructions)).toBe(true);
      expect(content).toContain(customPage.instructions);
      expect(content).toContain("Never invent a price");
      expect(content).toContain(PAGE_CRAFT);
      expect(content.endsWith("[Brief]\nHandmade bags")).toBe(true);
    }
  });

  it("asks with the person's words first, and names what the page may place, never its id", () => {
    const { content } = pageRequest({ title: "Winter", note: "Warm and short", kind: null, sectioned: false, languages: ["en", "ar"], campaign: null, choices, pictures: false, now: null });
    expect(content.startsWith("[What the person asked for]\nWarm and short\n\n[The page]\nA page of the store. Its title: Winter")).toBe(true);
    expect(content).toContain("English: ===PAGE en===\nArabic: ===PAGE ar===");
    expect(content).toContain("[Products]\np1: Classic tote\n\n[Categories]\nc1: Bags / حقائب");
    expect(content).not.toContain(ID);
    expect(content).not.toMatch(/\[Discounts\]|\[Pictures\]|\[WhatsApp\]|as it is now|\[Campaign goal\]/);
  });

  it("builds a page to the kind chosen; with none, a new page is told them all, and one written again keeps its shape", () => {
    const ask = { title: "Winter", note: null, kind: null, sectioned: false, languages: ["en" as const], campaign: null, choices, pictures: false, now: null };
    const old = { html: "<h1>Old</h1>", css: "" };
    expect(pageRequest({ ...ask, kind: "offer" }).content).toContain(pageKindNote("offer"));
    expect(pageRequest({ ...ask, kind: "offer", now: old }).content).toContain(pageKindNote("offer", true));
    expect(pageRequest(ask).content).toContain(PAGE_KINDS_NOTE);
    for (const quiet of [{ ...ask, now: old }, { ...ask, sectioned: true }, { ...ask, sectioned: true, kind: "offer" as const }]) expect(pageRequest(quiet).content).not.toContain("[What kind of page it is]");
  });

  it("for a campaign, gives its goal; asked again, the page as it is", () => {
    const { content } = pageRequest({ title: "Winter", note: null, kind: null, sectioned: false, languages: ["en"], campaign: { goal: "Sell gift sets", summary: "" }, choices: { ...choices, chat: true }, pictures: true, now: { html: "<h1>Old</h1>", css: "" } });
    expect(content).toContain("The landing page of a campaign");
    expect(content).toContain("[Campaign goal]\nSell gift sets");
    expect(content).toContain("The store has a WhatsApp button.");
    expect(content).toContain(`up to ${String(PAGE_PICTURES_MAX)} pictures for this page, beside those already on it`);
    expect(content.endsWith("keep what the person did not ask to change]\n<h1>Old</h1>")).toBe(true);
  });
});

const given = { choices, pictures: false, kept: [] as string[] };
describe("reading its answer", () => {
  it("takes a part for each language, one style for all, and turns short names into the store's ids", () => {
    const answer = `Here:\n===PAGE en===\n\`\`\`html\n<section><div data-block="product" data-product="p1"></div></section>\n\`\`\`\n===PAGE ar===\n<div data-block='products' data-category='C1' data-count="4"></div>\n===STYLE===\n.a{gap:1rem}\n===END===\n===PAGE en===\nnot this`;
    expect(readPages(answer, ["en", "ar"], given)!.pages).toEqual({
      en: { html: `<section><div data-block="product" data-product="${ID}"></div></section>`, css: ".a{gap:1rem}" },
      ar: { html: `<div data-block='products' data-category='${CATEGORY}' data-count="4"></div>`, css: ".a{gap:1rem}" },
    });
  });

  it("a name that was not given names nothing, and a language not asked for is left", () => {
    expect(readPages('===PAGE en===<div data-block="product" data-product="p9"></div>===PAGE ar===<p>x</p>', ["en"], given)!.pages).toEqual({ en: { html: '<div data-block="product" data-product=""></div>', css: "" } });
  });

  it("answers null when there is no page in it", () => {
    for (const answer of ["", "I cannot do that.", "===STYLE===\n.a{}", "===END===\n===PAGE en===\n<p>x</p>"]) expect(readPages(answer, ["en", "ar"], given)).toBeNull();
  });
});

describe("the pictures it asks its Designer for", () => {
  const picture = (number: string) => `<img data-picture="${number}" alt="x">`;
  const read = (html: string, list: string, more: Partial<typeof given> = {}) => readPages(`===PAGE en===${html}===PICTURES===\n${list}\n===STYLE===\n===END===`, ["en"], { ...given, pictures: true, ...more })!;

  it("takes each with its shape and what it shows, and stands an id in its place", () => {
    const { pages, pictures } = read(picture("1") + picture("2"), "1 | wide | A lit table | evening\n- 2 | TALL | Hands at work\nnot a line");
    expect(pictures).toMatchObject([{ ratio: [16, 9], note: "A lit table | evening" }, { ratio: [3, 4], note: "Hands at work" }]);
    expect(pages.en!.html).toBe(pictures.map(({ stand }) => `<img data-file="${stand}" alt="x">`).join(""));
  });

  it("reads them from one line too", () => {
    expect(read(picture("1"), "1 | wide | A lit table 2 | square | Hands").pictures).toMatchObject([{ note: "A lit table" }, { ratio: [1, 1], note: "Hands" }]);
  });

  it("leaves out one that was not described, one over the most, and all when none were offered", () => {
    expect(read(picture("3"), "1 | wide | A table").pages.en!.html).toBe('<img data-file="" alt="x">');
    const lines = Array.from({ length: PAGE_PICTURES_MAX + 2 }, (_, at) => `${String(at + 1)} | wide | Scene`).join("\n");
    expect(read(picture("1"), lines).pictures).toHaveLength(PAGE_PICTURES_MAX);
    const none = read(picture("1"), "1 | wide | A table", { pictures: false });
    expect(none).toMatchObject({ pictures: [], pages: { en: { html: '<img data-file="" alt="x">' } } });
  });

  it("keeps a picture the page had, and no other file it names", () => {
    const html = (file: string) => `<img data-file="${file}" alt="x">`;
    expect(read(html(ID) + html(CATEGORY), "", { kept: [ID] }).pages.en!.html).toBe(html(ID) + html(""));
  });
});

describe("the pages a chat asked for, as its Team chat is told of them", () => {
  it("are named by their ids with where each stands, and nothing is said when there is none", () => {
    expect(pagesNote([])).toBe("");
    const told = pagesNote([
      { id: "p-1", title: "Winter sale", state: "draft", going: false },
      { id: "p-2", title: "Eid", state: "public", going: false },
      { id: "p-3", title: "Gifts", state: "changed", going: true },
    ]).split("\n");
    expect(told.slice(1, 4)).toEqual(['- page p-1: "Winter sale", waits for the person to publish it', '- page p-2: "Eid", on the store', '- page p-3: "Gifts", being written now']);
    expect(told.at(-1)).toContain('"changes": its id');
  });
});

describe("a run", () => {
  it("is lost once nobody could still be working on it", () => {
    const start = new Date("2026-12-20T10:00:00Z");
    const after = (minutes: number) => new Date(start.getTime() + minutes * 60_000);
    expect(isRunLost("working", start, after(PAGE_RUN_STUCK_MINUTES))).toBe(false);
    expect(isRunLost("queued", start, after(PAGE_RUN_STUCK_MINUTES + 1))).toBe(true);
    expect(isRunLost("done", start, after(60))).toBe(false);
  });

  it("names a refusal it knows, and anything else as failed", () => {
    expect(pageRunErrorOf("credits_exhausted")).toBe("credits_exhausted");
    expect(pageRunErrorOf("internal_error")).toBe("failed");
  });
});
