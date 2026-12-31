import { LOGO_MARK, postSpace } from "./image-processing";
import { acrossPost, wordsFirst, artShape, type Box, planDesign, POST_DESIGNS, POST_TONES } from "./post-design";

/** docs/features/ai-media.md, A designed post */
const colours = { ground: "#0B5D3B", tone: "#1E6B4C", accent: "#F2B705", line: "#86AE9D", glow: "#0B5D3B" };
const SHAPES = [[1024, 1024], [832, 1024], [576, 1024], [1024, 576]] as const;
const logoAt = (width: number, height: number, rtl: boolean): Box => {
  const space = postSpace(width, height);
  const box = { width: Math.round(height * LOGO_MARK.height), height: Math.round(height * LOGO_MARK.height) };
  return { ...box, top: space.top, left: rtl ? width - space.edge - box.width : space.edge };
};
const inCanvas = (box: Box, width: number, height: number) => box.left >= 0 && box.top >= 0 && box.width > 0 && box.height > 0 && box.left + box.width <= width && box.top + box.height <= height;
const apart = (a: Box, b: Box) => a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;

describe("planDesign", () => {
  const every = POST_DESIGNS.flatMap((design) => SHAPES.flatMap(([width, height]) => POST_TONES.flatMap((tone) => [false, true].map((rtl) => ({ design, width, height, tone, rtl })))));

  it("keeps the window and the words inside the post, in every design, shape, tone and direction", () => {
    for (const { design, width, height, tone, rtl } of every) {
      const plan = planDesign(design, width, height, { rtl, tone, logo: logoAt(width, height, rtl), centred: false, colours });
      expect([design, width, height, tone, rtl, inCanvas(plan.window, width, height), inCanvas(plan.words, width, height)]).toEqual([design, width, height, tone, rtl, true, true]);
    }
  });

  it("gives the words real room, clear of the edges and of what an app's own buttons cover", () => {
    for (const { design, width, height, tone, rtl } of every) {
      const plan = planDesign(design, width, height, { rtl, tone, logo: logoAt(width, height, rtl), centred: false, colours });
      const space = postSpace(width, height);
      expect(plan.words.left).toBeGreaterThanOrEqual(space.edge - 1);
      expect(plan.words.left + plan.words.width).toBeLessThanOrEqual(width - space.edge + 1);
      expect(plan.words.top + plan.words.height).toBeLessThanOrEqual(height - space.bottom + 1);
      // At least a quarter of the post's height, and a third of its width. A stage has its headline apart, above the subject (`head`).
      const room = plan.words.height + (plan.head?.height ?? 0);
      expect([design, width, height, room >= height * 0.24, plan.words.width >= width * 0.3]).toEqual([design, width, height, true, true]);
    }
  });

  it("shows a stage's picture as a band that melts into the ground, with the headline above it and the rest under it", () => {
    for (const [width, height] of [[1024, 1024], [832, 1024], [576, 1024], [1024, 576]] as const) {
      const plan = planDesign("stage", width, height, { rtl: false, tone: "tech", logo: logoAt(width, height, false), centred: false, colours });
      // Full width; on a wide post the picture is the whole of it.
      expect([plan.window.left, plan.window.width]).toEqual([0, width]);
      if (width > height) expect([plan.window, plan.mask]).toEqual([{ left: 0, top: 0, width, height }, null]);
      else {
        expect(plan.mask).toContain('id="melt"');
        expect(plan.window.top).toBeLessThanOrEqual(plan.head!.top + plan.head!.height);
        expect(plan.window.top + plan.window.height).toBeGreaterThanOrEqual(plan.words.top);
      }
      // Nothing is drawn over the picture but, on a wide post, the ground's own shade.
      expect(plan.over).not.toMatch(/polygon|polyline|circle/);
      expect(inCanvas(plan.head!, width, height)).toBe(true);
      // The middle of the post is left to the subject.
      expect(plan.head!.top + plan.head!.height).toBeLessThanOrEqual(height * 0.35);
      expect(plan.words.top).toBeGreaterThanOrEqual(height * 0.67);
      // Beside the logo, never under or over it.
      expect(apart(plan.head!, logoAt(width, height, false))).toBe(true);
    }
  });

  it("draws a podium as a stage on a ground that grows lighter, with three rings", () => {
    const [podium, stage] = (["podium", "stage"] as const).map((design) => planDesign(design, 1024, 1024, { rtl: false, tone: "loud", logo: null, centred: false, colours }));
    expect([podium!.window, podium!.words, podium!.head]).toEqual([stage!.window, stage!.words, stage!.head]);
    expect(podium!.under).toContain('id="sweep"');
    expect(podium!.under.match(/<circle/g)).toHaveLength(3);
    expect(artShape("podium", 1024, 1024)).toBe("wide");
  });

  it("writes a post of words over the whole backdrop, on a soft cloud of its ground and nothing else", () => {
    for (const [width, height] of [[1024, 1024], [576, 1024], [1024, 576]] as const) {
      const plan = planDesign("type", width, height, { rtl: false, tone: "tech", logo: null, centred: false, colours });
      expect([plan.window, plan.mask, plan.under]).toEqual([{ left: 0, top: 0, width, height }, null, ""]);
      expect(plan.over).toContain('id="calm"');
      expect(plan.over).not.toContain("<polygon");
      expect(plan.over).not.toMatch(/feTurbulence|id="glow"/);
      expect(plan.centred).toBe(true);
    }
    expect(artShape("type", 1024, 1024)).toBeNull();
  });

  it("lays a fine grain on the ground of every tone but tech, and of a stage in every tone", () => {
    const drawn = (design: (typeof POST_DESIGNS)[number], tone: (typeof POST_TONES)[number]) => {
      const plan = planDesign(design, 1024, 1024, { rtl: false, tone, logo: null, centred: false, colours });
      return plan.under + plan.over;
    };
    for (const tone of ["loud", "calm", "elite"] as const) for (const design of ["slant", "arch", "frame"] as const) expect(drawn(design, tone)).toContain("feTurbulence");
    // Over a picture it keeps to the ground's own shape.
    expect(drawn("slant", "calm")).toContain('clip-path="url(#paper)"');
    for (const design of POST_DESIGNS.filter((each) => !acrossPost(each) && !wordsFirst(each))) expect(drawn(design, "tech")).not.toContain("feTurbulence");
    // A stage has it in every tone.
    for (const tone of POST_TONES) expect(drawn("stage", tone)).toContain("feTurbulence");
  });

  it("never puts the words where the picture is, on a post that is not wide", () => {
    for (const { design, width, height, tone, rtl } of every.filter((each) => each.width <= each.height && !acrossPost(each.design) && !wordsFirst(each.design))) {
      const plan = planDesign(design, width, height, { rtl, tone, logo: null, centred: false, colours });
      // A slant and a wave lay their ground over the lower edge of the picture: the words start under it.
      const window = design === "slant" || design === "wave" ? { ...plan.window, height: plan.window.height - 2 } : plan.window;
      expect([design, width, height, apart(plan.words, window)]).toEqual([design, width, height, true]);
    }
  });

  it("mirrors everything for a line that starts at the right", () => {
    for (const design of POST_DESIGNS.filter((each) => !acrossPost(each) && !wordsFirst(each))) {
      const [ltr, rtl] = [false, true].map((right) => planDesign(design, 1024, 576, { rtl: right, tone: "calm", logo: null, centred: false, colours }));
      expect(rtl!.words.left).toBe(1024 - ltr!.words.left - ltr!.words.width);
      expect(rtl!.window.left).toBe(1024 - ltr!.window.left - ltr!.window.width);
      expect(rtl!.sticker.x).toBe(1024 - ltr!.sticker.x);
      // On a wide post the words are at the start of the line and the picture at its end.
      expect(ltr!.words.left).toBeLessThan(ltr!.window.left);
    }
  });

  it("draws a tone its own way: a glow and a grid for tech, a fine border for elite, neither for the others", () => {
    const drawn = (tone: (typeof POST_TONES)[number]) => {
      const plan = planDesign("arch", 1024, 1024, { rtl: false, tone, logo: null, centred: false, colours });
      return plan.under + plan.over;
    };
    expect(drawn("tech")).toContain('id="glow"');
    expect(drawn("elite")).toContain('id="lift"');
    for (const tone of ["loud", "calm"] as const) expect(drawn(tone)).not.toMatch(/id="(glow|lift)"/);
  });
});

it("asks for the picture in a shape close to its window's", () => {
  expect([artShape("slant", 1024, 1024), artShape("frame", 832, 1024), artShape("cut", 1024, 1024)]).toEqual(["wide", "wide", "wide"]);
  expect([artShape("arch", 1024, 1024), artShape("circle", 832, 1024)]).toEqual(["square", "square"]);
  // A tall post's window and a wide post's are close to square in every design.
  for (const design of POST_DESIGNS.filter((each) => !acrossPost(each) && !wordsFirst(each))) expect([artShape(design, 576, 1024), artShape(design, 1024, 576)]).toEqual(["square", "square"]);
  // A stage's picture is a band across the post: wide, close to square on a tall post, and the post's own shape on a wide one.
  expect([artShape("stage", 1024, 1024), artShape("stage", 832, 1024), artShape("stage", 576, 1024), artShape("stage", 1024, 576)]).toEqual(["wide", "wide", "square", null]);
});
