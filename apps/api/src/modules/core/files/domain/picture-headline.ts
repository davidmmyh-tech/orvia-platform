/**
 * A post's words written straight on its picture (docs/features/ai-media.md, The headline): one
 * large line in the calm part of the picture, at most a few facts under it, and how to reach the
 * business along the bottom. Everything keeps one margin and one edge: the headline, what is
 * under it, the contact line and the logo (`postSpace`, `logoSpot`). The words are made readable
 * on whatever is behind them by a soft shade of the picture's own colour, only as strong as it
 * needs (`READABLE`), so a calm picture has none. Drawn by plain image work, never by a model.
 */
import { contrast, readableOn } from "@orvistra/templates";
import sharp from "sharp";
import { MAX_IMAGE_PIXELS } from "./file-rules";
import { LOGO_MARK, type LogoSide, logoSpot, postSpace, UnreadableImage } from "./image-processing";
import { fontToDraw } from "./picture-fonts";
import { type MarkFonts, type MarkLanguage, type MarkPalette, type MarkValues, pieces, present, type Piece, row, stack } from "./picture-marks";

/** How a set's words are laid: one for every picture of a campaign, from its look (campaign-styles.ts). */
export interface PostLayout {
  /** The part of the picture the headline is in. */
  headline: "top" | "bottom";
  /** The edge everything keeps: the start of the line (the right in Arabic), or the middle. */
  align: "start" | "centre";
  /** The headline's letters, as a share of the picture's shorter side. */
  size: number;
  bold: boolean;
  /** Latin words in capitals. Arabic has none. */
  caps: boolean;
}
export const POST_LAYOUT_DEFAULT: PostLayout = { headline: "bottom", align: "start", size: 0.085, bold: true, caps: false };

/** The side the logo keeps, so it shares the headline's edge. */
export const logoSideOf = (layout: PostLayout, language: MarkLanguage): LogoSide => (layout.align === "centre" ? "centre" : language === "ar" ? "right" : "left");

/** How far the words stand off what is behind them, at the worst tenth of it: the bound for text of any size. */
const READABLE = 4.5;
const HEADLINE_LINES_MAX = 3;
/** From one line of a headline to the next, in letter sizes. Arabic marks above and below the letters need a little more. */
const LINE_PITCH = { ar: 1.35, en: 1.12 } as const;
/** How much detail a part of a picture may have and still take words: the mean step between neighbouring points, of 255. A subject has more, a wall, a table or a sky less. */
const CALM = 5;
/** A step this large is the edge of a thing, and how much of the part may be edges: a corner of a product is few points, and still under the words. */
const EDGE = 26;
const EDGES_MAX = 0.004;
/** The strengths a shade is tried in, the lightest first. */
const SHADES = [0, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92];

const escape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A line broken into `count` lines as even as its words allow, so no word is left alone. Null: it has fewer words than that. */
export function balanced(text: string, count: number): string[] | null {
  const words = text.trim().split(/\s+/);
  if (words.length < count) return null;
  let best: { lines: string[]; widest: number } | null = null;
  const cut = (from: number, left: number, lines: string[]) => {
    if (left === 1) {
      const all = [...lines, words.slice(from).join(" ")];
      const widest = Math.max(...all.map((line) => [...line].length));
      if (!best || widest < best.widest) best = { lines: all, widest };
      return;
    }
    for (let to = from + 1; to <= words.length - left + 1; to += 1) cut(to, left - 1, [...lines, words.slice(from, to).join(" ")]);
  };
  cut(0, count, []);
  return (best as { lines: string[] } | null)?.lines ?? null;
}

/** The headline as one block: as few lines as fit at its size, evenly broken; smaller only when three lines do not. */
async function headline(text: string, look: { family: string; bold: boolean; size: number; color: string; maxWidth: number; align: "left" | "right" | "centre"; rtl: boolean }): Promise<Piece> {
  const draw = async (lines: string[], size: number): Promise<Piece> => {
    const one = await render(lines.slice(0, 1), size, null);
    if (lines.length === 1) return one;
    // A font brings its own space between lines, some twice what a headline takes: it is measured, then set.
    const own = ((await render(["ا", "ا"], size, null)).height - (await render(["ا"], size, null)).height) / size;
    return render(lines, size, Math.min(1, LINE_PITCH[look.rtl ? "ar" : "en"] / Math.max(own, 0.1)));
  };
  const render = async (lines: string[], size: number, pitch: number | null): Promise<Piece> => {
    // The text renderer turns "left" and "right" around for a line that reads from the right.
    const align = look.rtl && look.align !== "centre" ? (look.align === "right" ? "left" : "right") : look.align;
    const { data, info } = await sharp({ text: { text: `<span foreground="${look.color}"${pitch === null ? "" : ` line_height="${pitch.toFixed(3)}"`}>${lines.map(escape).join("\n")}</span>`, font: `${look.family}${look.bold ? " Bold" : ""} ${String(Math.max(8, Math.round(size)))}`, rgba: true, dpi: 72, align } })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { input: data, width: info.width, height: info.height };
  };
  let kept: { lines: string[]; piece: Piece } | null = null;
  for (let count = 1; count <= HEADLINE_LINES_MAX; count += 1) {
    const lines = balanced(text, count);
    if (!lines) break;
    const piece = await draw(lines, look.size);
    if (piece.width <= look.maxWidth) return piece;
    kept = { lines, piece };
  }
  let { piece } = kept!;
  let size = look.size;
  for (let turn = 0; turn < 3 && piece.width > look.maxWidth; turn += 1) {
    size = (size * look.maxWidth * 0.97) / piece.width;
    piece = await draw(kept!.lines, size);
  }
  return piece;
}

const hex = (channels: readonly number[]): string => `#${channels.map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0")).join("")}`;

interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}
const meanOf = async (picture: Buffer, area: Area): Promise<number[]> => (await sharp(await sharp(picture).extract(area).removeAlpha().png().toBuffer()).stats()).channels.slice(0, 3).map((channel) => channel.mean);

/** The contrast of `ink` with the worst tenth of what is in an area. */
async function readability(picture: Buffer, area: Area, ink: string): Promise<number> {
  const data = await sharp(picture).extract(area).removeAlpha().toColourspace("srgb").resize({ width: 40, height: 40, fit: "fill" }).raw().toBuffer();
  const each: number[] = [];
  for (let at = 0; at + 2 < data.length; at += 3) each.push(contrast(hex([data[at]!, data[at + 1]!, data[at + 2]!]), ink));
  each.sort((a, b) => a - b);
  return each[Math.floor(each.length / 10)]!;
}

/** Whether an area can take words: little detail in it, and no thing's edge crossing it. Brightness and colour count alike. */
async function isCalm(picture: Buffer, area: Area): Promise<boolean> {
  const { data, info } = await sharp(picture).extract(area).removeAlpha().toColourspace("srgb").resize({ width: 48, height: 24, fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  let edges = 0;
  let count = 0;
  for (let y = 0; y < info.height; y += 1)
    for (let x = 0; x < info.width; x += 1)
      for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
        if (x + dx >= info.width || y + dy >= info.height) continue;
        const [a, b] = [(y * info.width + x) * 3, ((y + dy) * info.width + x + dx) * 3];
        const step = Math.max(...[0, 1, 2].map((channel) => Math.abs(data[a + channel]! - data[b + channel]!)));
        sum += step;
        if (step > EDGE) edges += 1;
        count += 1;
      }
  return count > 0 && sum / count <= CALM && edges / count <= EDGES_MAX;
}

/** The picture with a soft shade from one of its edges, no stronger than the words in `area` need. */
async function shaded(picture: Buffer, size: { width: number; height: number }, area: Area, ink: string, edge: "top" | "bottom"): Promise<Buffer> {
  const ground = await meanOf(picture, area);
  const away = ink === "#FFFFFF" ? 0 : 255;
  const shade = hex(ground.map((channel) => channel * 0.25 + away * 0.75));
  // Whole under the words, and gone a little past them.
  const under = edge === "top" ? area.top + area.height : size.height - area.top;
  const reach = Math.min(size.height, Math.round(under + Math.min(size.width, size.height) * 0.16));
  let made = picture;
  for (const strength of SHADES) {
    if (strength > 0) {
      const at = under / reach;
      const [from, to] = edge === "top" ? ["0", "1"] : ["1", "0"];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(size.width)}" height="${String(reach)}"><defs><linearGradient id="g" x1="0" x2="0" y1="${from!}" y2="${to!}"><stop offset="0" stop-color="${shade}" stop-opacity="${String(strength)}"/><stop offset="${String(at)}" stop-color="${shade}" stop-opacity="${String(strength * 0.9)}"/><stop offset="1" stop-color="${shade}" stop-opacity="0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
      made = await sharp(picture).composite([{ input: Buffer.from(svg), left: 0, top: edge === "top" ? 0 : size.height - reach }]).png().toBuffer();
    }
    if ((await readability(made, area, ink)) >= READABLE) return made;
  }
  return made;
}

/**
 * Writes a post on its picture. The headline is the free line, else the offer, else the product's
 * name; what is left of the offer, the name and the price goes under it. The picture keeps its
 * size; the answer is a PNG. `logo`: one is on the picture, whose place is kept clear. Words are
 * never laid over the subject: where the layout's part of the picture is not calm (`CALM`), the
 * other end is taken if it is, and null is answered when neither is, for the caller to use a band.
 */
export async function withHeadline(picture: Buffer, post: { values: MarkValues; palette: MarkPalette; fonts: MarkFonts; language: MarkLanguage; layout: PostLayout; logo: boolean }): Promise<Buffer | null> {
  const { layout, language } = post;
  const { text, offer, productName, price, ...reach } = post.values;
  const head = text ?? offer ?? productName ?? null;
  try {
    let made: Buffer = await sharp(picture, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).flatten({ background: "#ffffff" }).png().toBuffer();
    const { width, height } = await sharp(made).metadata();
    const size = { width, height };
    const side = Math.min(width, height);
    const space = postSpace(width, height);
    const rtl = language === "ar";
    const align = layout.align === "centre" ? "centre" : rtl ? "right" : "left";
    const inner = width - space.edge * 2;
    // On a wide picture the words keep to their half, and the subject has the other.
    const maxWidth = width > height * 1.3 && align !== "centre" ? Math.round(inner * 0.55) : inner;
    const gap = Math.round(side * 0.03);
    const placed = (block: Piece, top: number): Area => ({ left: align === "left" ? space.edge : align === "right" ? width - space.edge - block.width : Math.round((width - block.width) / 2), top, width: block.width, height: block.height });
    const family = await fontToDraw(post.fonts.heading);
    const colours = (ink: string): MarkPalette => ({ ...post.palette, ink });
    /** Draws a block in the ink its place asks for, shades what is behind it and puts it there. */
    const put = async (build: (palette: MarkPalette) => Promise<Piece | null>, topOf: (block: Piece) => number, edge: "top" | "bottom"): Promise<void> => {
      const guess = await build(colours("#FFFFFF"));
      if (!guess) return;
      const ink = readableOn(hex(await meanOf(made, placed(guess, topOf(guess)))));
      const block = (await build(colours(ink)))!;
      const at = placed(block, topOf(block));
      made = await shaded(made, size, at, ink, edge);
      made = await sharp(made).composite([{ input: block.input, left: at.left, top: at.top }]).png().toBuffer();
    };

    const contact = async (palette: MarkPalette): Promise<Piece | null> => {
      const drawn = await pieces(reach, { palette, fonts: post.fonts, language }, side, inner, 1);
      const lines = await Promise.all([present([drawn.address, drawn.whatsapp]), present([drawn.phone, drawn.place])].filter((line) => line.length > 0).map((line) => row(line, Math.round(side * 0.03), rtl)));
      const fits = lines.every((line) => line.width <= inner);
      return stack(fits ? lines : present([drawn.address, drawn.whatsapp, drawn.phone, drawn.place]), Math.round(gap * 0.6), align);
    };
    const words = async (palette: MarkPalette): Promise<Piece | null> => {
      const said = layout.caps && !rtl ? (head ?? "").toUpperCase() : (head ?? "");
      const title = head === null ? null : await headline(said, { family, bold: layout.bold, size: side * layout.size, color: palette.ink, maxWidth, align, rtl });
      const under = await pieces({ ...(text !== undefined && offer !== undefined ? { offer } : {}), ...(head !== productName && productName !== undefined ? { productName } : {}), ...(price ? { price } : {}) }, { palette, fonts: post.fonts, language }, side, maxWidth, 0.9);
      return stack(present([title, under.name, under.price, under.offer]), gap, align);
    };
    /** At the bottom the words and the contact line are one block, in one ink over one shade. */
    const both = async (palette: MarkPalette): Promise<Piece | null> => stack(present([await words(palette), await contact(palette)]), Math.round(gap * 1.4), align);

    const topFrom = post.logo ? logoSpot(width, height, "left").top + Math.round(height * LOGO_MARK.height) + gap : space.top;
    const atTop = () => topFrom;
    const atBottom = (block: Piece) => Math.max(0, height - space.bottom - block.height);
    const calm = async (end: "top" | "bottom"): Promise<boolean> => {
      const block = await (end === "top" ? words : both)(colours("#FFFFFF"));
      return !block || (block.height < height * 0.5 && (await isCalm(made, placed(block, end === "top" ? topFrom : atBottom(block)))));
    };
    const wanted = layout.headline;
    const other = wanted === "top" ? "bottom" : "top";
    const end = (await calm(wanted)) ? wanted : (await calm(other)) ? other : null;
    if (end === null) return null;
    if (end === "top") {
      await put(words, atTop, "top");
      await put(contact, atBottom, "bottom");
    } else await put(both, atBottom, "bottom");
    return made;
  } catch (error) {
    throw new UnreadableImage(error);
  }
}
