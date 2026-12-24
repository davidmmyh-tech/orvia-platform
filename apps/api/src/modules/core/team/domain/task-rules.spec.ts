import { afterLostRun, isPauseCode, isStuck, lookNote, TASK_RECOVERIES, TASK_STUCK_MINUTES, taskRequest, taskSystemTurn } from "./task-rules";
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

  it("when changes were asked for, ends with the last draft and the note", () => {
    const again = taskRequest({ goal: "Winter launch", summary: "", what: "A banner", products: [], startFrom: null, redo: { draft: "Old text", note: "Shorter" } }).content;
    expect(again).toBe("[Campaign goal]\nWinter launch\n\n[Your task]\nA banner\n\n[Your last draft]\nOld text\n\n[Changes asked for: write the whole draft again with them]\nShorter");
  });

  it("tells every role that the team makes no video", () => {
    for (const role of Object.values(ROLES)) expect(role.instructions).toContain("It makes no video, audio or animation");
  });

  it("pauses on what can end by itself, and fails on the rest", () => {
    expect(["credits_exhausted", "plan_required", "ai_unavailable", "ai_media_closed", "brief_incomplete"].every(isPauseCode)).toBe(true);
    expect(isPauseCode("validation_failed")).toBe(false);
    expect(isPauseCode("photo_missing")).toBe(false);
  });

  it("the Designer of a campaign shows a product from its photo, or not at all", () => {
    const ask = (product: "photo" | "none" | null) => taskRequest({ goal: "Launch", summary: "", what: "Pictures", products: ["Cola"], startFrom: null, product }).content;
    expect(ask("photo")).toContain("draws the product from it, unchanged");
    expect(ask("none")).toContain("no picture shows the product");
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
