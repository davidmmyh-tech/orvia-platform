import { essential, fillTargets, pictureSlots } from "@orvistra/templates";
import { pictureForPost, ROLES, splitPictures } from "@/modules/core/team/team.module";
import { FILL_MAX_TOKENS, FILL_MIN_TOKENS, FILL_STUCK_MINUTES, fillErrorOf, fillMaxTokens, fillRequest, fillSystemTurn, isLost, pictureErrorOf, pictureSize, picturesRequest, picturesSystemTurn } from "./site-fill-rules";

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
    expect(content).not.toContain("theme.corners");
  });

  it("asks the Designer for one picture a place, numbered, in the shape every set of pictures is read in", () => {
    const slots = pictureSlots(essential);
    expect(picturesSystemTurn("[Brief]\nHandmade leather bags").content).toBe(`${ROLES.designer.instructions}\n\n[Brief]\nHandmade leather bags`);
    const { content } = picturesRequest({ slots, note: "Warm light" });
    expect(content.startsWith("[What the person asked for]\nWarm light")).toBe(true);
    expect(content).toContain("No words on any picture");
    // The places are listed as the answer is written: a picture for each, found by its place's number.
    const read = splitPictures(content);
    expect(read).toHaveLength(slots.length);
    expect(pictureForPost(read, 2)!.prompt).toContain(essential.notes["home.story.picture"]!.purpose);
    expect(pictureForPost(read, slots.length + 1)).toBeNull();
  });

  it("makes a picture in its place's shape, the longest side fixed", () => {
    expect(pictureSize([4, 3])).toEqual({ width: 1024, height: 768 });
    expect(pictureSize([3, 4])).toEqual({ width: 768, height: 1024 });
    expect(pictureSize([1, 1])).toEqual({ width: 1024, height: 1024 });
    expect(pictureSize([16, 9])).toEqual({ width: 1024, height: 576 });
    expect(pictureSize([100, 1])).toEqual({ width: 1024, height: 64 });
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
    expect(pictureErrorOf("ai_media_closed")).toBe("ai_media_closed");
    expect(fillErrorOf("ai_media_closed")).toBe("failed");
    expect(pictureErrorOf("credits_exhausted")).toBe("credits_exhausted");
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
