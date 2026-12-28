import { describeUses, essential, fillTargets } from "@orvistra/templates";
import { ROLES } from "@/modules/core/team/team.module";
import { FILL_MAX_TOKENS, FILL_MIN_TOKENS, FILL_STUCK_MINUTES, fillErrorOf, fillMaxTokens, fillRequest, fillSystemTurn, isLost, siteStandingNote } from "./site-fill-rules";

const all = fillTargets(essential);
const hero = fillTargets(essential, "hero");

describe("the fill action's rules", () => {
  it("asks the Web designer, with the brief in the system turn, told to state nothing the brief does not", () => {
    const turn = fillSystemTurn("[Brief]\nHandmade leather bags");
    expect(turn.role).toBe("system");
    expect(turn.content.startsWith(ROLES.web.instructions)).toBe(true);
    expect(turn.content).toContain("Never leave a placeholder");
    expect(turn.content).toContain("Never invent a price");
    expect(turn.content).toContain("one JSON object");
    expect(turn.content.endsWith("[Brief]\nHandmade leather bags")).toBe(true);
  });

  it("names each text with its bound and its note, in the store's languages, the person's note first", () => {
    const { role, content } = fillRequest({ targets: hero, languages: ["en", "ar"], note: "Make it warmer", now: null });
    expect(role).toBe("user");
    expect(content.startsWith("[What the person asked for]\nMake it warmer")).toBe(true);
    expect(content).toContain('English ("en") and Arabic ("ar")');
    expect(content).toContain(`"home.hero.title": a text of at most ${String(hero.find((target) => target.path === "home.hero.title")!.max)} characters. ${essential.notes["home.hero.title"]!.purpose}`);
    expect(content).not.toContain("[What they say now]");
    // Nothing that is not asked for is named.
    expect(content).not.toContain("about.text");
    expect(content).not.toContain("site.policies");
  });

  it("describes a list by its items, and says what a group holds now when it is written again", () => {
    const highlights = fillTargets(essential, "highlights");
    const { content } = fillRequest({ targets: highlights, languages: ["en"], note: null, now: { "home.highlights.title": { en: "Why us", ar: "" } } });
    expect(content.startsWith("[Languages]")).toBe(true);
    expect(content).toMatch(/"home\.highlights\.items": a list of at most \d+ items, each an object with "title": a text of at most \d+ characters \(.+\), "text": /);
    expect(content).toContain('[What they say now]\n"home.highlights.title": {"en":"Why us","ar":""}');
  });

  it("told that a proposal is its own last draft, is asked only for what the change needs", () => {
    const { content } = fillRequest({ targets: hero, languages: ["en"], note: "Shorter", now: { "home.hero.title": { en: "Bags that last" } }, redo: true });
    expect(content).toContain("[This is your last draft again]");
    expect(content).toContain('[What they say now]\n"home.hero.title": {"en":"Bags that last"}');
  });

  it("tells the Team chat of the draft that waits: a change takes its place, and none can start while one is made", () => {
    expect(siteStandingNote("waiting")).toContain("propose site_fill again");
    expect(siteStandingNote("making")).toContain("cannot start before that draft is ready");
    for (const state of ["waiting", "making"] as const) expect(siteStandingNote(state)).toMatch(/^\[The draft of the store's site\]\n/);
  });

  it("asks for the Web designer's choices by what each may be, and says where a picture is or will be", () => {
    const { content } = fillRequest({
      targets: fillTargets(essential),
      languages: ["en"],
      note: null,
      now: null,
      pictures: [
        { path: "home.hero.picture", state: "coming" },
        { path: "home.story.picture", state: "there" },
        { path: "about.picture", state: "none" },
      ],
    });
    expect(content).toContain(`"home.story.show": true or false. ${essential.notes["home.story.show"]!.purpose}`);
    expect(content).toContain('"home.hero.layout": one of "split", "centered". ');
    expect(content).toContain('[Pictures]\n"home.hero.picture": the Designer is making one now.\n"home.story.picture": has a picture.\n"about.picture": has no picture.');
    // The look is the designer's too (2026-12-22): a colour by its code, a font from the list it is given.
    expect(content).toContain('"theme.corners": one of "sharp", "soft", "round". ');
    expect(content).toContain('"theme.colors.main": a colour as "#RRGGBB", or null. ');
    // The policies stay the merchant's.
    expect(content).not.toContain("site.policies");
  });

  it("after a change of template, gives the store's own texts from the one before, to reuse where they fit", () => {
    const before = { template: "Essential", texts: { "home.story.text": { en: "Three sisters in Fayoum.", ar: "" } } };
    const { content } = fillRequest({ targets: fillTargets(essential), languages: ["en"], note: null, now: null, before });
    expect(content).toContain("[What the store said in its previous template, Essential]");
    expect(content).toContain('"home.story.text": {"en":"Three sisters in Fayoum.","ar":""}');
    expect(content.indexOf("[Settings to write]")).toBeLessThan(content.indexOf("[What the store said"));
    expect(fillRequest({ targets: fillTargets(essential), languages: ["en"], note: null, now: null }).content).not.toContain("previous template");
  });

  it("tells the model what the template is before the settings, and offers fonts only from the list it is given", () => {
    const fonts = fillTargets(essential, undefined, { fonts: ["Cairo"] });
    const { content } = fillRequest({ targets: fonts, languages: ["en"], note: null, now: null, template: essential.forDesigner, look: essential.look, has: describeUses(essential.uses) });
    expect(content.startsWith(`[The template]\n${essential.forDesigner}\n\n[The template's look]\n${essential.look}\n\n[What the store has]\n${describeUses(essential.uses)}`)).toBe(true);
    expect(content).toContain('"theme.headingFont": one of "Cairo", or null. ');
  });

  it("lets the model write what the texts can hold, within a floor and a ceiling", () => {
    const one = fillMaxTokens(hero, ["en"]);
    const two = fillMaxTokens(hero, ["en", "ar"]);
    expect(one).toBeGreaterThanOrEqual(FILL_MIN_TOKENS);
    expect(two).toBeGreaterThan(one);
    expect(fillMaxTokens(all, ["en", "ar"])).toBeLessThanOrEqual(FILL_MAX_TOKENS);
    expect(fillMaxTokens([], ["en"])).toBe(FILL_MIN_TOKENS);
  });

  it("reads any refusal it does not know as failed", () => {
    expect(fillErrorOf("credits_exhausted")).toBe("credits_exhausted");
    expect(fillErrorOf("nothing_usable")).toBe("nothing_usable");
    expect(fillErrorOf("some_new_refusal")).toBe("failed");
    expect(fillErrorOf(null)).toBe("failed");
    // The switch for pictures is a reason of the pictures only.
    expect(fillErrorOf("ai_media_closed")).toBe("failed");
  });

  it("counts a run nobody ended as lost after its time", () => {
    const asked = new Date("2027-01-19T10:00:00Z");
    const after = (minutes: number) => new Date(asked.getTime() + minutes * 60_000);
    expect(isLost("working", asked, after(FILL_STUCK_MINUTES))).toBe(false);
    expect(isLost("working", asked, after(FILL_STUCK_MINUTES + 1))).toBe(true);
    expect(isLost("queued", asked, after(FILL_STUCK_MINUTES + 1))).toBe(true);
    expect(isLost("done", asked, after(600))).toBe(false);
  });
});
