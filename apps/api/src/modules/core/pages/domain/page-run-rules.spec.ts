import { templates } from "@orvistra/templates";
import { ROLES } from "@/modules/core/team/team.module";
import { isRunLost, PAGE_RUN_STUCK_MINUTES, type PageChoices, pageRequest, pageRunErrorOf, pageSystemTurn, readPages } from "./page-run-rules";

const ID = "11111111-1111-4111-8111-111111111111";
const CATEGORY = "22222222-2222-4222-8222-222222222222";
const choices: PageChoices = { products: [{ id: ID, name: "Classic tote" }], categories: [{ id: CATEGORY, name: "Bags / حقائب" }], discounts: [], chat: false };

/** docs/features/sites/custom-pages.md */
describe("asking the Web designer for a page", () => {
  it("always gives the store's own template's instructions, then the brief", () => {
    for (const { customPage } of Object.values(templates)) {
      const { role, content } = pageSystemTurn(customPage.instructions, "[Brief]\nHandmade bags");
      expect(role).toBe("system");
      expect(content.startsWith(ROLES.web.instructions)).toBe(true);
      expect(content).toContain(customPage.instructions);
      expect(content).toContain("Never invent a price");
      expect(content.endsWith("[Brief]\nHandmade bags")).toBe(true);
    }
  });

  it("asks with the person's words first, and names what the page may place, never its id", () => {
    const { content } = pageRequest({ title: "Winter", note: "Warm and short", languages: ["en", "ar"], campaign: null, choices, now: null });
    expect(content.startsWith("[What the person asked for]\nWarm and short\n\n[The page]\nA page of the store. Its title: Winter")).toBe(true);
    expect(content).toContain("English: ===PAGE en===\nArabic: ===PAGE ar===");
    expect(content).toContain("[Products]\np1: Classic tote\n\n[Categories]\nc1: Bags / حقائب");
    expect(content).not.toContain(ID);
    expect(content).not.toMatch(/\[Discounts\]|\[WhatsApp\]|as it is now|\[Campaign goal\]/);
  });

  it("for a campaign, gives its goal; asked again, the page as it is", () => {
    const { content } = pageRequest({ title: "Winter", note: null, languages: ["en"], campaign: { goal: "Sell gift sets", summary: "" }, choices: { ...choices, chat: true }, now: { html: "<h1>Old</h1>", css: "" } });
    expect(content).toContain("The landing page of a campaign");
    expect(content).toContain("[Campaign goal]\nSell gift sets");
    expect(content).toContain("The store has a WhatsApp button.");
    expect(content.endsWith("keep what the person did not ask to change]\n<h1>Old</h1>")).toBe(true);
  });
});

describe("reading its answer", () => {
  it("takes a part for each language, one style for all, and turns short names into the store's ids", () => {
    const answer = `Here:\n===PAGE en===\n\`\`\`html\n<section><div data-block="product" data-product="p1"></div></section>\n\`\`\`\n===PAGE ar===\n<div data-block='products' data-category='C1' data-count="4"></div>\n===STYLE===\n.a{gap:1rem}\n===END===\n===PAGE en===\nnot this`;
    expect(readPages(answer, ["en", "ar"], choices)).toEqual({
      en: { html: `<section><div data-block="product" data-product="${ID}"></div></section>`, css: ".a{gap:1rem}" },
      ar: { html: `<div data-block='products' data-category='${CATEGORY}' data-count="4"></div>`, css: ".a{gap:1rem}" },
    });
  });

  it("a name that was not given names nothing, and a language not asked for is left", () => {
    expect(readPages('===PAGE en===<div data-block="product" data-product="p9"></div>===PAGE ar===<p>x</p>', ["en"], choices)).toEqual({ en: { html: '<div data-block="product" data-product=""></div>', css: "" } });
  });

  it("answers null when there is no page in it", () => {
    for (const answer of ["", "I cannot do that.", "===STYLE===\n.a{}", "===END===\n===PAGE en===\n<p>x</p>"]) expect(readPages(answer, ["en", "ar"], choices)).toBeNull();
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
