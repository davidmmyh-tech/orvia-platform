import { CAMPAIGN_STYLE_IDS, CAMPAIGN_STYLES, layoutOf, roomFor, STYLE_SHAPE, styledMovement, styledPrompt, styleNote, styleOf } from "./campaign-styles";
import { taskRequest } from "./task-rules";

/** docs/features/plan-and-tasks.md, The look */
describe("a campaign's look", () => {
  it("is one of ours, however it was written, and none for anything else", () => {
    expect(styleOf(" Retro ")).toBe("retro");
    for (const none of ["", "watercolour", "constructor", null, undefined, 3]) expect(styleOf(none)).toBeNull();
    for (const id of CAMPAIGN_STYLE_IDS) expect(STYLE_SHAPE).toContain(`"${id}"`);
  });

  it("goes with every picture in the same words, after what each shows, with the brand's colours", () => {
    const colors = [{ role: "main", hex: "#E4002B" }, { role: null, hex: "#123456" }];
    const [first, second] = ["The can on a tray", "The can by a window"].map((prompt) => styledPrompt(prompt, "festive", colors));
    expect(first!.startsWith("The can on a tray\n\n")).toBe(true);
    expect(first!.slice("The can on a tray".length)).toBe(second!.slice("The can by a window".length));
    expect(first).toContain(CAMPAIGN_STYLES.festive.look);
    expect(first).toContain("main #E4002B");
    expect(first).not.toContain("#123456");
    expect(first).toContain("keeps its own colours, label and shape exactly");
  });

  it("goes with every clip, and with none of it work asked directly stays as it was written", () => {
    expect(styledMovement("Steam rises.", "dark")).toContain(CAMPAIGN_STYLES.dark.moves);
    expect([styledPrompt("The can", null), styledMovement("Steam rises.", null)]).toEqual(["The can", "Steam rises."]);
  });

  it("stands in place of the store's look for whoever makes the pictures", () => {
    const base = { goal: "Sell", summary: "", what: "Pictures", products: [], startFrom: null, look: "The store is pale" };
    expect(taskRequest({ ...base, style: "night" }).content).toContain(styleNote("night"));
    expect(taskRequest({ ...base, style: "night" }).content).not.toContain("The store is pale");
    expect(taskRequest(base).content).toContain("The store is pale");
  });

  it("lays every post of a campaign one way, and asks for the room its headline needs", () => {
    for (const id of CAMPAIGN_STYLE_IDS) {
      const layout = layoutOf(id);
      expect(layout.size).toBeGreaterThanOrEqual(0.07);
      expect(roomFor(layout)).toContain(layout.headline === "top" ? "the upper third is one calm" : "the lower third is one calm");
    }
    expect(layoutOf(null)).toEqual(layoutOf("natural"));
  });

  // Worn by videos too (VIDEO_RULES), and the product is never described.
  it.each(CAMPAIGN_STYLE_IDS)("%s is photographed, with no people and nothing said of the product", (id) => {
    const { look, moves } = CAMPAIGN_STYLES[id];
    expect(`${look} ${moves}`).not.toMatch(/\b(illustration|cartoon|render|people|person|face|product|label|logo|bottle|can)\b/i);
    expect(look.length).toBeLessThan(480);
  });
});
