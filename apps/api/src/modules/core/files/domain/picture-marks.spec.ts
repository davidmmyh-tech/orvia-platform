import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { contrast } from "@orvistra/templates";
import sharp from "sharp";
import { FONT_CHOICES } from "@/modules/core/brand/brand.module";
import { LOGO_MARK, postSpace, UnreadableImage } from "./image-processing";
import { FONT_DEFAULT, FONT_WEIGHTS, fontSources, fontToDraw, knowFont, unpackWoff } from "./picture-fonts";
import { drawLine, endCard, logoOverlay, type MarkValues, marksPalette, withMarks } from "./picture-marks";

const plain = (r: number, g: number, b: number, width = 400, height = 500) => sharp({ create: { width, height, channels: 3, background: { r, g, b } } }).png().toBuffer();
const at = async (bytes: Buffer, left: number, top: number) => [...(await sharp(bytes).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer())];
const rgb = (hex: string) => [1, 3, 5].map((from) => parseInt(hex.slice(from, from + 2), 16));

/** Which columns of a see-through picture have any ink. */
async function inkColumns(bytes: Buffer): Promise<boolean[]> {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return Array.from({ length: info.width }, (_, x) => Array.from({ length: info.height }, (_, y) => data[(y * info.width + x) * 4 + 3]!).some((alpha) => alpha > 40));
}
/** The middle of the widest gap between two inked parts of a line, as a share of its width: where the space between two words is. */
async function widestGap(bytes: Buffer): Promise<number> {
  const columns = await inkColumns(bytes);
  let best = { from: 0, length: 0 };
  let from = -1;
  columns.forEach((ink, x) => {
    if (!ink && from < 0) from = x;
    if (ink && from >= 0) {
      if (from > 0 && x - from > best.length) best = { from, length: x - from };
      from = -1;
    }
  });
  return (best.from + best.length / 2) / columns.length;
}
/** How many pixels of a region are close to a colour. */
async function countOf(bytes: Buffer, region: { left: number; top: number; width: number; height: number }, hex: string): Promise<number> {
  const want = rgb(hex);
  const data = await sharp(bytes).extract(region).removeAlpha().raw().toBuffer();
  let count = 0;
  for (let i = 0; i < data.length; i += 3) if (Math.abs(data[i]! - want[0]!) + Math.abs(data[i + 1]! - want[1]!) + Math.abs(data[i + 2]! - want[2]!) < 40) count += 1;
  return count;
}

const style = { family: "Cairo", bold: true, size: 48, color: "#000000", maxWidth: 4000 };
const palette = marksPalette({ main: "#0B5D3B", accent: "#F2B705", background: null, text: null });
const fonts = { heading: "Cairo", body: "Tajawal" };

describe("the brand's fonts as files", () => {
  it("unpacks a WOFF into the font it wraps, and refuses what is not one", () => {
    const [source] = fontSources("Cairo", 700);
    const font = unpackWoff(readFileSync(source!));
    // A TrueType file opens with its version, 1.0.
    expect(font.readUInt32BE(0)).toBe(0x00010000);
    expect(() => unpackWoff(Buffer.from("not a font at all, only words that are long enough"))).toThrow();
  });

  it("has every font of the brand kit's list in both weights, for Arabic and for Latin", async () => {
    for (const family of FONT_CHOICES) {
      for (const weight of FONT_WEIGHTS) expect(fontSources(family, weight).map((file) => /-(arabic|latin)-\d+-normal\.woff$/.exec(file)![1])).toEqual(["arabic", "latin"]);
      expect(await fontToDraw(family)).toBe(family);
    }
  });

  it("draws in the default when the brand names no font, or one with no file here", async () => {
    expect(await knowFont("A font typed by hand", 400)).toBe(false);
    expect(await fontToDraw("A font typed by hand")).toBe(FONT_DEFAULT);
    expect(await fontToDraw(null)).toBe(FONT_DEFAULT);
  });
});

describe("drawLine", () => {
  it("draws a line in the font it is asked for: two families give two different lines", async () => {
    const [cairo, amiri] = await Promise.all([fontToDraw("Cairo"), fontToDraw("Amiri")]);
    const text = "Winter gift set 2026";
    const a = await drawLine(text, { ...style, family: cairo });
    const b = await drawLine(text, { ...style, family: amiri });
    expect(a.width).toBeGreaterThan(100);
    expect(a.input.equals(b.input)).toBe(false);
    expect(Math.abs(a.height - b.height) + Math.abs(a.width - b.width)).toBeGreaterThan(0);
    // Bold is wider than regular in the same family.
    expect(a.width).toBeGreaterThan((await drawLine(text, { ...style, family: cairo, bold: false })).width);
  });

  it("joins Arabic letters: the same letters kept apart are a much wider line", async () => {
    await fontToDraw("Cairo");
    const word = "خصم على كل المنتجات";
    const joined = await drawLine(word, style);
    // A zero-width non-joiner between every two letters forbids joining: each letter is then drawn alone.
    const apart = await drawLine([...word].join("\u200C"), style);
    expect(joined.width).toBeGreaterThan(100);
    expect(apart.width).toBeGreaterThan(joined.width * 1.15);
  });

  it("lays an Arabic line from the right and an English one from the left", async () => {
    await fontToDraw("Cairo");
    // A long word, then a short one: the space between them is near the end of the line.
    expect(await widestGap((await drawLine("Alexandria by", style)).input)).toBeGreaterThan(0.6);
    expect(await widestGap((await drawLine("الإسكندرية في", style)).input)).toBeLessThan(0.4);
  });

  it("keeps a number and a Latin word in their own order inside an Arabic line", async () => {
    await fontToDraw("Cairo");
    // "…  SAVE20": in a right-to-left line the code, written last, is at the far left.
    const code = await drawLine("SAVE20", style);
    const line = await drawLine("خصم بكود SAVE20", style);
    const columns = await inkColumns(line.input);
    // The first space wide enough to stand between two words, from the left: it comes right after the code.
    let run = 0;
    const firstGap = columns.findIndex((ink) => (run = ink ? 0 : run + 1) >= 8) - 7;
    expect(Math.abs(firstGap - code.width)).toBeLessThan(code.width * 0.12);
  });

  it("makes a line smaller until it fits, and never cuts it", async () => {
    await fontToDraw("Cairo");
    const long = "A very long line of words that would never fit in a narrow column of a picture";
    const fitted = await drawLine(long, { ...style, maxWidth: 300 });
    expect(fitted.width).toBeLessThanOrEqual(300);
    expect(fitted.width).toBeGreaterThan(240);
    expect(fitted.height).toBeLessThan((await drawLine(long, style)).height);
  });
});

describe("marksPalette", () => {
  it("is readable whatever the brand's colours: the words on the ground, the chip against the ground, the words on the chip", () => {
    const mains = ["#0B5D3B", "#FFFFFF", "#111111", "#F2B705", "#7A7A7A", "#E63946", "#FFF3B0"];
    for (const main of mains) {
      for (const accent of [null, main, "#F2B705", "#1D3557", "#FFFFFF"]) {
        const made = marksPalette({ main, accent, background: null, text: null });
        expect(made.ground).toBe(main);
        // The better of white and near-black: 4.5 to 1 or more, but for a few mid greys where neither reaches it.
        expect(contrast(made.ink, made.ground)).toBeGreaterThanOrEqual(main === "#7A7A7A" ? 4.39 : 4.5);
        expect(contrast(made.chip, made.ground)).toBeGreaterThanOrEqual(3);
        expect(contrast(made.chipInk, made.chip)).toBeGreaterThanOrEqual(4.39);
      }
    }
  });

  it("keeps the accent for the chip where it stands off the ground, and draws a brand with no colours in the neutral ones", () => {
    expect(palette).toMatchObject({ ground: "#0B5D3B", ink: "#FFFFFF", chip: "#F2B705", chipInk: "#111111" });
    expect(marksPalette({ main: null, accent: null, background: null, text: null })).toMatchObject({ ground: "#1F1F1F", ink: "#FFFFFF", chip: "#FFFFFF", chipInk: "#111111" });
    // And the identity's own accent, background and text, which a designed post is drawn in.
    expect(palette).toMatchObject({ accent: "#F2B705", paper: "#FFFFFF" });
  });
});

describe("withMarks", () => {
  const values: MarkValues = { productName: "Winter gift set", offer: "20% off with code WINTER", price: { now: "EGP 960", was: "EGP 1,200", from: false }, text: "Order before Friday", storeAddress: "aroma.example.com", whatsapp: "+201001234567" };

  it("draws a band across the bottom in the brand's ground colour, and leaves the picture above it alone", async () => {
    const made = await withMarks(await plain(255, 255, 255, 1024, 1024), { values, palette, fonts, language: "en", place: "band" });
    expect(await sharp(made).metadata()).toMatchObject({ format: "png", width: 1024, height: 1024 });
    expect(await at(made, 3, 1020)).toEqual(rgb(palette.ground));
    expect(await at(made, 1020, 1020)).toEqual(rgb(palette.ground));
    expect(await at(made, 512, 500)).toEqual([255, 255, 255]);
    // No taller than a third of the picture, and nothing nearer the edges than the logo's margin.
    const column = await sharp(made).extract({ left: 2, top: 0, width: 1, height: 1024 }).removeAlpha().raw().toBuffer();
    const top = Array.from({ length: 1024 }, (_, y) => y).find((y) => column[y * 3] !== 255)!;
    expect(1024 - top).toBeLessThan(1024 / 3);
    const margin = Math.round(1024 * LOGO_MARK.margin);
    expect(await countOf(made, { left: 0, top, width: margin - 2, height: 1024 - top }, palette.ink)).toBe(0);
    expect(await countOf(made, { left: 1024 - margin + 2, top, width: margin - 2, height: 1024 - top }, palette.ink)).toBe(0);
    expect(await countOf(made, { left: 0, top: 1024 - margin + 2, width: 1024, height: margin - 2 }, palette.ink)).toBe(0);
    // The name is at the start of the line, the offer's chip at its end.
    expect(await countOf(made, { left: 0, top, width: 400, height: 1024 - top }, palette.ink)).toBeGreaterThan(300);
    expect(await countOf(made, { left: 624, top, width: 400, height: 1024 - top }, palette.chip)).toBeGreaterThan(300);
    // Nothing at the start of the line is in the chip's colour but the disc a number's sign stands on.
    const unreached = Object.fromEntries(Object.entries(values).filter(([key]) => key !== "whatsapp")) as MarkValues;
    const bare = await withMarks(await plain(255, 255, 255, 1024, 1024), { values: unreached, palette, fonts, language: "en", place: "band" });
    expect(await countOf(bare!, { left: 0, top: 700, width: 400, height: 324 }, palette.chip)).toBe(0);
    expect(await countOf(made, { left: 0, top, width: 400, height: 1024 - top }, palette.chip)).toBeGreaterThan(300);
  });

  it("lays an Arabic band from the right: the name at the right, the offer at the left", async () => {
    const arabic: MarkValues = { productName: "طقم هدايا الشتا", offer: "خصم ٢٠٪ بكود WINTER", price: { now: "٩٦٠ ج.م", was: "١٬٢٠٠ ج.م", from: false } };
    const made = await withMarks(await plain(255, 255, 255, 1024, 1024), { values: arabic, palette, fonts, language: "ar", place: "band" });
    expect(await countOf(made, { left: 0, top: 724, width: 400, height: 300 }, palette.chip)).toBeGreaterThan(300);
    expect(await countOf(made, { left: 624, top: 724, width: 400, height: 300 }, palette.chip)).toBe(0);
    expect(await countOf(made, { left: 700, top: 724, width: 324, height: 300 }, palette.ink)).toBeGreaterThan(300);
  });

  it("draws a card in the bottom corner at the end of the line, and nothing else", async () => {
    const white = await plain(255, 255, 255, 1024, 576);
    const en = await withMarks(white, { values, palette, fonts, language: "en", place: "corner" });
    expect(await countOf(en, { left: 512, top: 288, width: 512, height: 288 }, palette.ground)).toBeGreaterThan(5000);
    expect(await countOf(en, { left: 0, top: 0, width: 500, height: 576 }, palette.ground)).toBe(0);
    expect(await at(en, 1020, 572)).toEqual([255, 255, 255]);
    const ar = await withMarks(white, { values, palette, fonts, language: "ar", place: "corner" });
    expect(await countOf(ar, { left: 0, top: 288, width: 512, height: 288 }, palette.ground)).toBeGreaterThan(5000);
    expect(await countOf(ar, { left: 524, top: 0, width: 500, height: 576 }, palette.ground)).toBe(0);
  });

  it("gives the picture back as it was when there is no value, and refuses bytes that are no picture", async () => {
    const white = await plain(255, 255, 255);
    expect(await withMarks(white, { values: {}, palette, fonts, language: "en", place: "band" })).toBe(white);
    await expect(withMarks(Buffer.from("no picture"), { values, palette, fonts, language: "en", place: "band" })).rejects.toBeInstanceOf(UnreadableImage);
  });
});

describe("endCard", () => {
  it("is a full frame of the video's size in the ground colour, with no transparency, the logo and the values centred", async () => {
    const logo = { main: await plain(200, 0, 0, 300, 100), dark: await plain(250, 250, 250, 300, 100) };
    for (const [width, height] of [[720, 1280], [960, 960], [1280, 720]] as const) {
      const card = await endCard({ width, height, values: { productName: "Winter gift set", price: { now: "EGP 960", was: null, from: true }, storeAddress: "aroma.example.com" }, logo, palette, fonts, language: "en" });
      expect(await sharp(card).metadata()).toMatchObject({ format: "png", width, height, hasAlpha: false });
      for (const [x, y] of [[2, 2], [width - 3, 2], [2, height - 3], [width - 3, height - 3]] as const) expect(await at(card, x, y)).toEqual(rgb(palette.ground));
      // The ground is dark, so the logo for dark backgrounds is the one shown; the words are in the middle.
      expect(await countOf(card, { left: 0, top: 0, width, height }, "#FAFAFA")).toBeGreaterThan(1000);
      expect(await countOf(card, { left: 0, top: 0, width, height }, "#C80000")).toBe(0);
      const middle = { left: Math.round(width * 0.25), top: Math.round(height * 0.2), width: Math.round(width * 0.5), height: Math.round(height * 0.6) };
      expect(await countOf(card, middle, palette.ink)).toBeGreaterThan(500);
    }
  });

  it("is the plain ground when nothing is on it", async () => {
    const card = await endCard({ width: 320, height: 320, values: {}, logo: null, palette, fonts, language: "ar" });
    expect(await countOf(card, { left: 0, top: 0, width: 320, height: 320 }, palette.ground)).toBe(320 * 320);
  });
});

describe("logoOverlay", () => {
  it("is see-through but for the logo, at the place a logo sits on a picture", async () => {
    const logo = { main: await plain(200, 0, 0, 300, 100), dark: await plain(0, 200, 0, 300, 100) };
    const over = await logoOverlay(await plain(250, 250, 250, 720, 1280), logo, 720, 1280);
    expect(await sharp(over).metadata()).toMatchObject({ format: "png", width: 720, height: 1280, hasAlpha: true });
    const { edge: margin, top } = postSpace(720, 1280);
    const pixel = async (left: number, top: number) => [...(await sharp(over).extract({ left, top, width: 1, height: 1 }).raw().toBuffer())];
    expect(await pixel(margin + 2, top + 2)).toEqual([200, 0, 0, 255]);
    expect((await pixel(margin - 2, top - 2))[3]).toBe(0);
    expect((await pixel(360, 640))[3]).toBe(0);
    // On a dark first frame, the logo for dark backgrounds.
    const dark = await logoOverlay(await plain(10, 10, 20, 720, 1280), logo, 720, 1280);
    expect([...(await sharp(dark).extract({ left: margin + 2, top: top + 2, width: 1, height: 1 }).raw().toBuffer())]).toEqual([0, 200, 0, 255]);
  });
});

/**
 * Not a check: with `MARK_SAMPLES_DIR` set, writes what a band, a corner card and an end card look
 * like in English and Arabic at every shape, to be looked at by a person.
 */
const samples = process.env.MARK_SAMPLES_DIR;
(samples ? describe : describe.skip)("samples", () => {
  it("writes them", async () => {
    mkdirSync(samples!, { recursive: true });
    const ground = async (width: number, height: number) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3e7d3"/><stop offset="1" stop-color="#b98b5e"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${String(width / 2)}" cy="${String(height * 0.42)}" r="${String(Math.min(width, height) * 0.22)}" fill="#7a3e1d"/></svg>`;
      return sharp(Buffer.from(svg)).png().toBuffer();
    };
    const said: Record<"en" | "ar", MarkValues> = {
      en: { productName: "Winter gift set", offer: "20% off with code WINTER", price: { now: "EGP 960", was: "EGP 1,200", from: true }, text: "Order before Friday", storeAddress: "aroma.example.com", whatsapp: "+201001234567" },
      ar: { productName: "طقم هدايا الشتا", offer: "خصم ٢٠٪ بكود WINTER", price: { now: "٩٦٠ ج.م", was: "١٬٢٠٠ ج.م", from: true }, text: "اطلبها قبل الجمعة", storeAddress: "aroma.example.com", whatsapp: "+201001234567" },
    };
    const logo = { main: await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" rx="20" fill="#0B5D3B"/><circle cx="50" cy="50" r="28" fill="#F2B705"/></svg>')).png().toBuffer(), dark: await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" rx="20" fill="#ffffff"/><circle cx="50" cy="50" r="28" fill="#F2B705"/></svg>')).png().toBuffer() };
    for (const language of ["en", "ar"] as const) {
      const look = { palette, fonts: language === "ar" ? { heading: "Cairo", body: "Tajawal" } : { heading: "Rubik", body: "Readex Pro" }, language };
      for (const [name, [width, height]] of Object.entries({ square: [1024, 1024], portrait: [832, 1024], tall: [576, 1024], wide: [1024, 576] } as const)) {
        for (const place of ["band", "corner"] as const) writeFileSync(join(samples!, `picture-${name}-${place}-${language}.png`), await withMarks(await ground(width, height), { values: said[language], ...look, place }));
      }
      writeFileSync(join(samples!, `picture-square-band-few-${language}.png`), await withMarks(await ground(1024, 1024), { values: { productName: said[language].productName, price: { ...said[language].price!, from: false } }, ...look, place: "band" }));
      for (const [name, [width, height]] of Object.entries({ tall: [720, 1280], square: [960, 960], wide: [1280, 720] } as const)) {
        writeFileSync(join(samples!, `video-end-${name}-${language}.png`), await endCard({ width, height, values: said[language], logo, ...look }));
        const frame = await sharp(await ground(width, height)).composite([{ input: await logoOverlay(await ground(width, height), logo, width, height) }]).png().toBuffer();
        writeFileSync(join(samples!, `video-logo-${name}-${language}.png`), frame);
      }
    }
  }, 120_000);
});
