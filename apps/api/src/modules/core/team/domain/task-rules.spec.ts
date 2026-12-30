import { GENERIC_PICTURE, PRODUCT_NOT_SHOWN, PRODUCTS_BY_PICTURE, afterLostRun, isPauseCode, isStuck, lookNote, needsPerson, NO_PRODUCT_RULE, PERSON_ENDS_CODES, TASK_RECOVERIES, TASK_STUCK_MINUTES, taskRequest, taskSystemTurn, withoutProduct } from "./task-rules";
import { ROLES } from "./roles";

describe("task rules", () => {
  it("starts a task's request with the role's instructions and the brief, so the same role shares a cache entry", () => {
    const turn = taskSystemTurn("web", "Brand name: Tote House");
    expect(turn).toEqual({ role: "system", content: `${ROLES.web.instructions}\n\nBrand name: Tote House` });
  });

  it("asks with the campaign, the products and the approved draft, and ends with the task", () => {
    const full = taskRequest({ goal: "Winter launch", summary: "Gift sets first", what: "A banner", products: ["Classic tote"], startFrom: "The page text" }).content;
    expect(full).toBe("[Campaign goal]\nWinter launch\n\n[Summary of the conversation so far]\nGift sets first\n\n[Products this task is about]\nClassic tote\n\n[Approved draft to start from]\nThe page text\n\n[Your task]\nA banner");
    expect(taskRequest({ goal: "Winter launch", summary: "", what: "A banner", products: [], startFrom: null }).content).toBe("[Campaign goal]\nWinter launch\n\n[Your task]\nA banner");
  });

  it("tells whoever makes a picture the look of the store's template, before the task, and nothing when there is none", () => {
    const told = taskRequest({ goal: null, summary: "", what: "Three shots", products: [], startFrom: null, look: "A night: dark, one lit subject." }).content;
    expect(told).toBe(`${lookNote("A night: dark, one lit subject.")}\n\n[Your task]\nThree shots`);
    expect(told.startsWith("[The store's look]\nA night: dark, one lit subject.\n")).toBe(true);
    // The look gives way to what is asked, and never changes a product.
    expect(told).toContain("What the task and the person ask for comes first");
    expect(told).toContain("A product in a photo is never changed to fit.");
    expect(taskRequest({ goal: null, summary: "", what: "Three shots", products: [], startFrom: null, look: null }).content).toBe("[Your task]\nThree shots");
  });

  it("tells what day it is before anything else, to a role that plans days, and nothing to the others", () => {
    const base = { goal: "Spring sale", summary: "", what: "Three posts", products: [], startFrom: null };
    expect(taskRequest({ ...base, today: "[Today]\nThursday" }).content).toMatch(/^\[Today\]\nThursday\n\n\[Campaign goal\]\nSpring sale/);
    expect(taskRequest(base).content).toMatch(/^\[Campaign goal\]/);
  });

  it("starts from the draft it takes the place of, its own task first; a draft of its own takes over once it has one", () => {
    const base = { goal: null, summary: "", what: "Three warmer posts", products: [], startFrom: null };
    const asked = taskRequest({ ...base, replaces: "### Post: instagram" }).content;
    expect(asked).toContain("[The draft this takes the place of]");
    expect(asked.indexOf("[Your task]")).toBeLessThan(asked.indexOf("[The draft this takes the place of]"));
    expect(asked).toMatch(/### Post: instagram$/);
    const again = taskRequest({ ...base, replaces: "The one before", redo: { draft: "Mine", note: "Shorter" } }).content;
    expect(again).toContain("[Your last draft]\nMine");
    expect(again).not.toContain("The one before");
    expect(taskRequest(base).content).not.toContain("takes the place of");
  });

  it("when changes were asked for, ends with the last draft and the note", () => {
    const again = taskRequest({ goal: "Winter launch", summary: "", what: "A banner", products: [], startFrom: null, redo: { draft: "Old text", note: "Shorter" } }).content;
    expect(again).toBe("[Campaign goal]\nWinter launch\n\n[Your task]\nA banner\n\n[Your last draft]\nOld text\n\n[Changes asked for: write the whole draft again with them]\nShorter");
  });

  it("tells every role what the team makes: text, pictures and short videos made from pictures, and promises no sound, which depends on the models set", () => {
    for (const role of Object.values(ROLES)) {
      expect(role.instructions).toContain("The team makes text, pictures and short videos made from pictures.");
      expect(role.instructions).not.toContain("instrumental music");
      expect(role.instructions).toContain("no filmed footage, no one seen speaking, no song");
      expect(role.instructions).not.toContain("silent");
    }
  });

  it("pauses on what can end by itself, and fails on the rest", () => {
    expect(["credits_exhausted", "plan_required", "ai_unavailable", "ai_media_closed", "ai_video_closed", "brief_incomplete"].every(isPauseCode)).toBe(true);
    expect(isPauseCode("validation_failed")).toBe(false);
    expect(isPauseCode("photo_missing")).toBe(false);
  });

  it("a task needs the person when its draft waits, when it failed, and when it is paused for what they can end", () => {
    expect(needsPerson({ status: "in_review", error: null })).toBe(true);
    expect(needsPerson({ status: "failed", error: "failed" })).toBe(true);
    expect(PERSON_ENDS_CODES.every((error) => needsPerson({ status: "queued", error }))).toBe(true);
    // A switch or a service that is off is nobody's to settle; nor is a task that is simply queued, being made or done.
    for (const error of ["ai_unavailable", "ai_media_closed", "ai_video_closed", null]) expect(needsPerson({ status: "queued", error })).toBe(false);
    for (const status of ["working", "waiting", "changes_requested", "approved", "cancelled"]) expect(needsPerson({ status, error: null })).toBe(false);
    // Every reason a person ends is a pause.
    expect(PERSON_ENDS_CODES.every(isPauseCode)).toBe(true);
  });

  it("the Designer of a campaign shows a product from its photo, or not at all", () => {
    const ask = (product: "photo" | "none" | null) => taskRequest({ goal: "Launch", summary: "", what: "Pictures", products: ["Cola"], startFrom: null, product }).content;
    expect(ask("photo")).toContain("draws the product from it, unchanged");
    expect(ask("none")).toContain("no picture shows the product");
    expect(ask("none")).toContain("in the business's identity");
    // The image model is told too, whatever the Designer wrote.
    // Generic is not empty: the occasion is seen, and the image model is not told to take its signs away.
    for (const told of [PRODUCT_NOT_SHOWN, PRODUCTS_BY_PICTURE]) expect(told).toContain(GENERIC_PICTURE);
    expect(GENERIC_PICTURE).toContain("recognised at a glance");
    expect(NO_PRODUCT_RULE).toContain("any decoration of an occasion");
    expect(withoutProduct("A jar on a shelf. ")).toBe(`A jar on a shelf.\n${NO_PRODUCT_RULE}`);
    expect(ask(null)).not.toContain("[The product]");
    const told = taskSystemTurn("designer", "BRIEF").content;
    expect(told).toContain("a product is shown only from its photo");
    expect(told).toContain("No post is left without a picture");
    expect(taskSystemTurn("social", "BRIEF").content).toContain("never a placeholder, a bracket or a blank");
    // Product shots are the Designer's too, told by the shots' rules; the brief still closes the turn.
    const shots = taskSystemTurn("designer", "BRIEF", "shots").content;
    expect(shots).toContain("Here you make product shots");
    expect(shots).not.toContain("No post is left without a picture");
    expect(shots.endsWith("\n\nBRIEF")).toBe(true);
  });

  it("a task that lost its run starts again a few times, then fails", () => {
    expect(afterLostRun(1)).toBe("queued");
    expect(afterLostRun(TASK_RECOVERIES)).toBe("queued");
    expect(afterLostRun(TASK_RECOVERIES + 1)).toBe("failed");
  });

  it("calls a task stuck only while it works, past the limit", () => {
    const now = new Date("2027-01-01T12:00:00Z");
    const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
    expect(isStuck("working", ago(TASK_STUCK_MINUTES + 1), now)).toBe(true);
    expect(isStuck("working", ago(TASK_STUCK_MINUTES - 1), now)).toBe(false);
    expect(isStuck("failed", ago(600), now)).toBe(false);
    expect(isStuck("working", null, now)).toBe(false);
  });
});
