import sharp from "sharp";
import { LOGO_MARK, postSpace, UnreadableImage } from "./image-processing";
import { balanced, designAt, designColours, designOf, groundAt, logoSideOf, POST_LAYOUT_DEFAULT, type PostLayout, withHeadline } from "./picture-headline";
import { marksPalette } from "./picture-marks";
import { planDesign } from "./post-design";
import { contrast } from "@orvistra/templates";

/** docs/features/ai-media.md, A designed post */
const RED = { r: 200, g: 30, b: 30 };
const art = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: RED } }).png().toBuffer();
const palette = marksPalette({ main: "#0B5D3B", accent: "#F2B705", background: "#FFFFFF", text: "#17211F" });
const layout: PostLayout = { designs: ["slant"], tone: "calm", ground: "main", align: "start", bold: true, caps: false };
const base = { palette, fonts: { heading: "Cairo", body: "Cairo" }, layout, logo: null };
const pixel = async (bytes: Buffer, x: number, y: number): Promise<number[]> => [...(await sharp(bytes).extract({ left: x, top: y, width: 1, height: 1 }).removeAlpha().raw().toBuffer())];
const isRed = (colour: number[]) => colour[0]! > 150 && colour[1]! < 90 && colour[2]! < 90;

/** The box of the pixels in a region that are nearly white: the words on a dark ground. */
async function lettersIn(bytes: Buffer, region: { left: number; top: number; width: number; height: number }): Promise<{ left: number; right: number; top: number; bottom: number }> {
  const { data, info } = await sharp(bytes).extract(region).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const box = { left: Infinity, right: -1, top: Infinity, bottom: -1 };
  for (let at = 0; at < data.length; at += 3) {
    if (data[at]! < 235 || data[at + 1]! < 235 || data[at + 2]! < 235) continue;
    const [x, y] = [(at / 3) % info.width, Math.floor(at / 3 / info.width)];
    box.left = Math.min(box.left, x + region.left);
    box.right = Math.max(box.right, x + region.left);
    box.top = Math.min(box.top, y + region.top);
    box.bottom = Math.max(box.bottom, y + region.top);
  }
  return box;
}

describe("withHeadline", () => {
  it("shows the picture in its window and writes the words on the brand's ground, never on the picture", async () => {
    const made = await withHeadline(await art(1000, 1000), { ...base, language: "en", values: { text: "Order today" } });
    const plan = planDesign("slant", 1000, 1000, { rtl: false, tone: "calm", logo: null, centred: false, colours: designColours(palette, "main") });
    expect(isRed(await pixel(made, 500, 200))).toBe(true);
    // Under the words, the identity's main colour.
    // A fine grain lies on it: each pixel stays within a few shades of the colour.
    const ground = await pixel(made, 990, 990);
    for (const [index, shade] of [0x0b, 0x5d, 0x3b].entries()) expect(Math.abs(ground[index]! - shade)).toBeLessThan(24);
    const letters = await lettersIn(made, plan.words);
    expect(letters.right).toBeGreaterThan(0);
    expect(letters.top).toBeGreaterThanOrEqual(plan.words.top);
    // The words start at the start of the line: the left in English, the right in Arabic.
    const { edge } = postSpace(1000, 1000);
    expect(Math.abs(letters.left - edge)).toBeLessThan(14);
    const arabic = await lettersIn(await withHeadline(await art(1000, 1000), { ...base, language: "ar", values: { text: "اطلب النهارده" } }), plan.words);
    expect(Math.abs(1000 - edge - arabic.right)).toBeLessThan(14);
  });

  it("gives the logo a white plate at the corner the line starts at", async () => {
    const logo = await sharp({ create: { width: 200, height: 200, channels: 3, background: { r: 10, g: 10, b: 10 } } }).png().toBuffer();
    const space = postSpace(1000, 1000);
    const inPlate = [space.edge - 6, space.top - 6] as const;
    const english = await withHeadline(await art(1000, 1000), { ...base, logo, language: "en", values: { text: "Order today" } });
    expect(await pixel(english, ...inPlate)).toEqual([255, 255, 255]);
    const arabic = await withHeadline(await art(1000, 1000), { ...base, logo, language: "ar", values: { text: "اطلب النهارده" } });
    expect(await pixel(arabic, 1000 - space.edge + 5, space.top - 6)).toEqual([255, 255, 255]);
    expect(isRed(await pixel(arabic, ...inPlate))).toBe(true);
    expect(Math.round(1000 * LOGO_MARK.height)).toBe(100);
  });

  it("fits everything in the room it has, however much is said", async () => {
    const values = { text: "A much longer headline that has to break over several lines", productName: "House blend", offer: "20% off this week", price: { now: "EGP 240", was: "EGP 300", from: true }, storeAddress: "a-long-store-name.example.com", whatsapp: "+20 100 123 4567", phone: "+20 2 2345 6789", place: "Maadi, Cairo" };
    for (const [width, height] of [[1024, 576], [576, 1024], [1024, 1024]] as const)
      for (const design of ["slant", "circle", "cut"] as const) {
        const plan = planDesign(design, width, height, { rtl: false, tone: "calm", logo: null, centred: false, colours: designColours(palette, "main") });
        const made = await withHeadline(await art(width, height), { ...base, layout: { ...layout, designs: [design] }, language: "en", values });
        const letters = await lettersIn(made, { left: 0, top: 0, width, height });
        expect([design, width, letters.left >= plan.words.left - 2, letters.right <= plan.words.left + plan.words.width + 2, letters.bottom <= plan.words.top + plan.words.height + 2]).toEqual([design, width, true, true, true]);
      }
  });

  it("is the size it is asked for, whatever the picture's own shape, and refuses what is no picture", async () => {
    const made = await withHeadline(await art(1024, 576), { ...base, language: "en", values: { text: "Order today" }, size: [1024, 1024] });
    expect(await sharp(made).metadata()).toMatchObject({ format: "png", width: 1024, height: 1024 });
    expect(await sharp(await withHeadline(await art(1024, 576), { ...base, language: "en", values: { text: "Order today" } })).metadata()).toMatchObject({ width: 1024, height: 576 });
    await expect(withHeadline(Buffer.from("no"), { ...base, language: "en", values: { text: "x" } })).rejects.toBeInstanceOf(UnreadableImage);
  });
});

describe("designColours", () => {
  const brand = marksPalette({ main: "#0F4A43", accent: "#FF7A45", background: "#FFF8F0", text: "#17211F" });

  it("uses only the identity's colours for the ground, the words and the accent", () => {
    expect(designColours(brand, "main")).toMatchObject({ ground: "#0F4A43", ink: "#FFFFFF", accent: "#FF7A45" });
    // The pale ground is the identity's own background, its words the main colour.
    expect(designColours(brand, "pale")).toMatchObject({ ground: "#FFF8F0", ink: "#0F4A43" });
    // The night ground is the identity's dark colour.
    expect(designColours(brand, "night")).toMatchObject({ ground: "#0F4A43", ink: "#FFFFFF", accent: "#FF7A45" });
  });

  it("takes another of the identity's colours where the accent would not be seen, and a deep shade where it has no dark colour", () => {
    const pale = designColours(marksPalette({ main: "#0F4A43", accent: "#FFE9A8", background: "#FFFFFF", text: "#17211F" }), "pale");
    expect(pale.accent).toBe("#0F4A43");
    // The brand's own accent is kept on paper while it can be told from it at all: it is drawn as shapes and very large letters only.
    expect(designColours(marksPalette({ main: "#0F4A43", accent: "#FF7A45", background: "#FFFFFF", text: "#17211F" }), "pale").accent).toBe("#FF7A45");
    const bright = designColours(marksPalette({ main: "#F2B705", accent: "#1F7A3A", background: "#FFFFFF", text: "#6B6B6B" }), "night");
    expect(contrast(bright.ground, "#FFFFFF")).toBeGreaterThan(12);
    for (const ground of ["main", "pale", "night"] as const) {
      const colours = designColours(brand, ground);
      expect(contrast(colours.ink, colours.ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colours.accent, colours.ground)).toBeGreaterThanOrEqual(2.2);
    }
  });
});

it("a line breaks as evenly as its words allow", () => {
  expect(balanced("New season out now", 2)).toEqual(["New season", "out now"]);
  expect(balanced("One", 2)).toBeNull();
});

it("the pictures of a set take the look's designs in turn", () => {
  const three: PostLayout = { ...POST_LAYOUT_DEFAULT, designs: ["slant", "arch", "wave"] };
  expect([1, 2, 3, 4].map((picture) => designAt(three, picture))).toEqual(["slant", "arch", "wave", "slant"]);
  // A set with an opening post has it first, whatever was picked for that picture, and its own designs in turn after it.
  const opened = { ...three, opening: "type" as const };
  expect([1, 2, 3, 4, 5].map((picture) => designAt(opened, picture))).toEqual(["type", "slant", "arch", "wave", "slant"]);
  expect([designOf(opened, 1, "podium"), designOf(opened, 2, "podium"), designOf(opened, 3, null), designOf(three, 1, "podium"), designOf(three, 1)]).toEqual(["type", "podium", "arch", "podium", "slant"]);
  // Every second picture stands on the other of the brand's grounds.
  expect([1, 2, 3].map((picture) => groundAt(three, picture))).toEqual(["main", "pale", "main"]);
  expect([1, 2].map((picture) => groundAt({ ...three, ground: "pale" }, picture))).toEqual(["pale", "main"]);
  expect([1, 2].map((picture) => groundAt({ ...three, ground: "night" }, picture))).toEqual(["night", "main"]);
});

it("the logo keeps the corner a line starts at", () => {
  expect([logoSideOf("en"), logoSideOf("ar")]).toEqual(["left", "right"]);
});
