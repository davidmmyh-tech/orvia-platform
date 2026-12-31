import { POST_DESIGNS } from "@/modules/core/files/files.module";
import { artFor, campaignLayout, CAMPAIGN_OPENING, PANEL_ART, PODIUM_ART, TYPE_ART, CAMPAIGN_STYLE_IDS, CAMPAIGN_STYLES, layoutOf, PHOTO_TO_POST, POST_ART, STAGE_ART, STYLE_SHAPE, styledMovement, styledPrompt, styleNote, styleOf } from "./campaign-styles";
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

  it("gives every look designs of its own to lay its posts in, and asks for a picture a window can crop", () => {
    for (const id of CAMPAIGN_STYLE_IDS) {
      const layout = layoutOf(id);
      // Several, so the posts of a set are not all one layout.
      expect(layout.designs.length).toBeGreaterThanOrEqual(2);
      expect(new Set(layout.designs).size).toBe(layout.designs.length);
      for (const design of layout.designs) expect(POST_DESIGNS).toContain(design);
    }
    // What the looks are for decides how loud they are drawn.
    expect([layoutOf("bold").tone, layoutOf("minimal").tone, layoutOf("dark").tone, layoutOf("tech").tone]).toEqual(["loud", "elite", "elite", "tech"]);
    expect(layoutOf(null).designs.length).toBeGreaterThanOrEqual(2);
    expect(POST_ART).toContain("centred");
    expect(POST_ART).toContain("Draw no letters");
    // A stage is asked with its top and bottom plain, where the picture melts into the ground; every other design with the subject in the middle of a window.
    expect([artFor("stage"), artFor("arch"), artFor("frame")]).toEqual([STAGE_ART, POST_ART, POST_ART]);
    // A slant and a wave cover the picture's lower edge: the subject is asked above it.
    expect([artFor("slant"), artFor("wave")]).toEqual([PANEL_ART, PANEL_ART]);
    expect(PANEL_ART).toContain("upper three quarters");
    expect(STAGE_ART).toContain("Draw no letters");
    // A podium is a stage in a studio of the brand's own colour.
    expect(artFor("podium")).toBe(PODIUM_ART);
    expect(PODIUM_ART).toContain("white podium");
    // A post of words has a backdrop with nothing in its middle, decorated for the occasion.
    expect(artFor("type")).toBe(TYPE_ART);
    expect(TYPE_ART).toContain("no product");
    expect(TYPE_ART).toContain("Ramadan");
    // Every campaign opens with one, in every look; work outside a campaign does not.
    for (const id of CAMPAIGN_STYLE_IDS) {
      expect(campaignLayout(id)).toEqual({ ...layoutOf(id), opening: CAMPAIGN_OPENING });
      expect(layoutOf(id).opening).toBeUndefined();
      expect(layoutOf(id).designs).not.toContain(CAMPAIGN_OPENING);
    }
    expect(CAMPAIGN_OPENING).toBe("type");
    expect(PODIUM_ART).toContain("brand's main colour");
    // A person's own photo is placed for the post, and the product in it is not changed.
    expect(PHOTO_TO_POST).toContain("stay exactly as in the photos");
  });

  // Worn by videos too (VIDEO_RULES), and the product is never described.
  it.each(CAMPAIGN_STYLE_IDS)("%s is photographed, with no people and nothing said of the product", (id) => {
    const { look, moves } = CAMPAIGN_STYLES[id];
    expect(`${look} ${moves}`).not.toMatch(/\b(illustration|cartoon|render|people|person|face|product|label|logo|bottle|can)\b/i);
    expect(look.length).toBeLessThan(480);
  });
});
