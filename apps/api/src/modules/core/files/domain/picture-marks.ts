/**
 * What is put on a picture or a video after it is made (docs/features/ai-media.md, What goes on):
 * the business's own facts, written in the brand's fonts and colours by plain image work. No
 * model draws any of it. One layout system for every shape: sizes are shares of the picture's
 * shorter side, everything keeps the same margin from the edges as the logo does (`LOGO_MARK`),
 * and Arabic is laid from the right. Three pieces: a band or a corner card on a picture, a full
 * end card for a video, and the logo alone on a see-through frame to lay over a video. This file
 * knows no store and no brand: it is handed values that were already read.
 */
import { contrast, readableOn, resolveTheme, themeSchema } from "@orvistra/templates";
import sharp from "sharp";
import { MAX_IMAGE_PIXELS } from "./file-rules";
import { LOGO_MARK, logoLayer, type LogoSide, logoSpot, postSpace, UnreadableImage } from "./image-processing";
import { fontToDraw } from "./picture-fonts";

export type MarkLanguage = "ar" | "en";
export type MarkPlace = "band" | "corner";

/** The values to write, each already read from its source and worded in the language drawn. One left out is not drawn. */
export interface MarkValues {
  productName?: string;
  /** A discount, in a line. */
  offer?: string;
  /** What it sells at now, the price crossed out beside it when the store shows one, and whether other variants cost more ("From"). */
  price?: { now: string; was: string | null; from: boolean };
  /** The one free line, as written. */
  text?: string;
  storeAddress?: string;
  whatsapp?: string;
  /** The business's phone. */
  phone?: string;
  /** Where the business is, in a line. */
  place?: string;
}

/** The colours it is drawn in: the ground and what is written on it, and the chip an offer sits in. */
export interface MarkPalette {
  ground: string;
  ink: string;
  chip: string;
  chipInk: string;
  /** The identity's own accent, background and text colours, as its pages are drawn in. */
  accent: string;
  paper: string;
  text: string;
}
/** The brand's fonts by name. One with no file here, or none, is drawn in the default. */
export interface MarkFonts {
  heading: string | null;
  body: string | null;
}

/** The fixed word beside a price that other variants go above. `ar` is Egyptian Arabic. A number has no word beside it: its sign says what it is (`REACH_SIGNS`). */
export const MARK_WORDS: Record<MarkLanguage, { from: string }> = { en: { from: "From" }, ar: { from: "من" } };

/** How far a chip's colour must stand off the ground to be seen as a shape (the store's own bound for a mark). */
const CHIP_CONTRAST = 3;

/**
 * The colours of a brand as they are written on a picture, by the rule a store's page is drawn
 * with (`resolveTheme`): the ground is the main colour and the words on it whichever of white and
 * near-black reads better (the better of the two is at least 4.4 to 1 on any colour, and 4.5 or more on all but a few mid greys); an offer's chip is the accent where it stands off the ground, else the
 * words' own colour, with its text readable on it. A brand with no colours is drawn in the neutral ones.
 */
export function marksPalette(colors: { main: string | null; accent: string | null; background: string | null; text: string | null }): MarkPalette {
  const theme = resolveTheme(themeSchema.parse({}), { colors, fonts: { heading: null, body: null } });
  const ground = theme.colors.main;
  const ink = theme.onMain;
  const chip = contrast(theme.colors.accent, ground) >= CHIP_CONTRAST ? theme.colors.accent : ink;
  return { ground, ink, chip, chipInk: readableOn(chip), accent: theme.colors.accent, paper: theme.colors.background, text: theme.colors.text };
}

export interface Piece {
  input: Buffer;
  width: number;
  height: number;
}

const escape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * One line of text as a see-through picture, drawn by the image library's text renderer (Pango,
 * which shapes Arabic and orders mixed lines itself). `size` is the letters' size in pixels. A
 * line wider than `maxWidth` is drawn again smaller until it fits: nothing is ever cut.
 */
export async function drawLine(text: string, style: { family: string; bold: boolean; size: number; color: string; maxWidth: number; strike?: boolean }): Promise<Piece> {
  const draw = async (size: number) => {
    const markup = `<span foreground="${style.color}"${style.strike ? ' strikethrough="true"' : ""}>${escape(text)}</span>`;
    const { data, info } = await sharp({ text: { text: markup, font: `${style.family}${style.bold ? " Bold" : ""} ${String(Math.max(8, Math.round(size)))}`, rgba: true, dpi: 72 } })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { input: data, width: info.width, height: info.height };
  };
  let size = style.size;
  let piece = await draw(size);
  // More than once: a smaller size does not narrow a line by exactly its share.
  for (let turn = 0; turn < 3 && piece.width > style.maxWidth; turn += 1) {
    size = (size * style.maxWidth * 0.97) / piece.width;
    piece = await draw(size);
  }
  return piece;
}

const shape = (width: number, height: number, radius: number, fill: string): Buffer =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}"><rect width="${String(width)}" height="${String(height)}" rx="${String(radius)}" ry="${String(radius)}" fill="${fill}"/></svg>`);

/** Pieces side by side on one see-through strip, their bottoms level, or their middles (`middle`). `rtl`: the first piece is at the right. */
export async function row(pieces: Piece[], gap: number, rtl: boolean, middle = false): Promise<Piece> {
  if (pieces.length === 1) return pieces[0]!;
  const width = pieces.reduce((sum, piece) => sum + piece.width, 0) + gap * (pieces.length - 1);
  const height = Math.max(...pieces.map((piece) => piece.height));
  let at = rtl ? width : 0;
  const placed = pieces.map((piece) => {
    const left = rtl ? at - piece.width : at;
    at = rtl ? left - gap : left + piece.width + gap;
    return { input: piece.input, left, top: middle ? Math.round((height - piece.height) / 2) : height - piece.height };
  });
  const input = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(placed).png().toBuffer();
  return { input, width, height };
}

/** Pieces one under the other on one see-through block. `align`: where each sits across it. */
export async function stack(pieces: Piece[], gap: number, align: "left" | "right" | "centre"): Promise<Piece | null> {
  if (pieces.length === 0) return null;
  const width = Math.max(...pieces.map((piece) => piece.width));
  const height = pieces.reduce((sum, piece) => sum + piece.height, 0) + gap * (pieces.length - 1);
  let top = 0;
  const placed = pieces.map((piece) => {
    const at = { input: piece.input, left: align === "left" ? 0 : align === "right" ? width - piece.width : Math.round((width - piece.width) / 2), top };
    top += piece.height + gap;
    return at;
  });
  const input = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(placed).png().toBuffer();
  return { input, width, height };
}

/** The signs a way to reach the business is known by, drawn in a box of 24: a speech bubble with a handset in it for the chat number, a phone, and a pin. Drawn here as plain shapes. */
const REACH_SIGNS = {
  whatsapp: (ink: string, ground: string) => `<path d="M12 4.6c-4.3 0-7.8 3-7.8 6.8 0 1.5.6 2.9 1.6 4.1l-1 3.9 4-1.4c1 .4 2.1.6 3.2.6 4.3 0 7.8-3 7.8-6.8S16.3 4.6 12 4.6z" fill="${ink}"/><path d="M9.3 9.200c0 3 2.4 5.4 5.4 5.4" fill="none" stroke="${ground}" stroke-width="1.5" stroke-linecap="round"/><circle cx="9.3" cy="9.1" r="1.25" fill="${ground}"/><circle cx="14.8" cy="14.6" r="1.25" fill="${ground}"/>`,
  phone: (ink: string, ground: string) => `<rect x="7.6" y="3.8" width="8.8" height="16.4" rx="2" fill="${ink}"/><rect x="9.1" y="6" width="5.8" height="9.6" rx="0.5" fill="${ground}"/><circle cx="12" cy="17.9" r="0.95" fill="${ground}"/>`,
  place: (ink: string, ground: string) => `<path d="M12 3.8c-3.3 0-6 2.6-6 5.9 0 4.3 6 10.5 6 10.5s6-6.2 6-10.5c0-3.3-2.7-5.9-6-5.9z" fill="${ink}"/><circle cx="12" cy="9.7" r="2.2" fill="${ground}"/>`,
} as const;
export type ReachSign = keyof typeof REACH_SIGNS;

/**
 * One way to reach the business as a chip: its sign on a disc and the value in bold beside it,
 * with no word: the sign says what the number is. `outlined`: the disc is a ring, for a layout
 * that shouts nothing. `size` is the value's letters in pixels.
 */
export async function reachChip(sign: ReachSign, value: string, look: { family: string; ink: string; disc: string; discInk: string; outlined?: boolean; size: number; maxWidth: number; rtl: boolean }): Promise<Piece> {
  const d = Math.round(look.size * 1.75);
  const gap = Math.round(look.size * 0.42);
  const [ground, ink] = look.outlined ? ["none", look.disc] : [look.disc, look.discInk];
  const ring = look.outlined ? ` stroke="${look.disc}" stroke-width="${String(Math.max(1.5, d * 0.045))}"` : "";
  const inset = look.outlined ? Math.max(1.5, d * 0.045) / 2 : 0;
  // The holes of a sign show what is behind the disc when it is only a ring.
  const disc = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(d)}" height="${String(d)}"><circle cx="${String(d / 2)}" cy="${String(d / 2)}" r="${String(d / 2 - inset)}" fill="${ground}"${ring}/><g transform="translate(${String(d * 0.19)},${String(d * 0.19)}) scale(${String((d * 0.62) / 24)})">${REACH_SIGNS[sign](ink, look.outlined ? look.discInk : look.disc)}</g></svg>`)).png().toBuffer();
  const width = look.maxWidth - d - gap;
  const words = await drawLine(value, { family: look.family, bold: true, size: look.size, color: look.ink, maxWidth: width });
  const height = Math.max(d, words.height);
  const total = d + gap + words.width;
  const input = await sharp({ create: { width: total, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: disc, left: look.rtl ? total - d : 0, top: Math.round((height - d) / 2) },
      { input: words.input, left: look.rtl ? 0 : d + gap, top: Math.round((height - words.height) / 2) },
    ])
    .png()
    .toBuffer();
  return { input, width: total, height };
}

interface Drawn {
  name: Piece | null;
  offer: Piece | null;
  price: Piece | null;
  text: Piece | null;
  address: Piece | null;
  whatsapp: Piece | null;
  phone: Piece | null;
  place: Piece | null;
}

/** Every value as its piece, at sizes that are shares of `side`, none wider than `maxWidth`. */
export async function pieces(values: MarkValues, look: { palette: MarkPalette; fonts: MarkFonts; language: MarkLanguage }, side: number, maxWidth: number, scale: number): Promise<Drawn> {
  const [heading, body] = await Promise.all([fontToDraw(look.fonts.heading), fontToDraw(look.fonts.body)]);
  const { ink, chip, chipInk } = look.palette;
  const rtl = look.language === "ar";
  const words = MARK_WORDS[look.language];
  const px = (share: number) => side * share * scale;
  const line = (text: string, family: string, bold: boolean, share: number, color = ink, strike = false, width = maxWidth) => drawLine(text, { family, bold, size: px(share), color, maxWidth: width, strike });

  const name = values.productName ? await line(values.productName, heading, true, 0.05) : null;
  let offer: Piece | null = null;
  if (values.offer) {
    const padX = Math.round(px(0.02));
    const padY = Math.round(px(0.01));
    const label = await line(values.offer, heading, true, 0.034, chipInk, false, maxWidth - padX * 2);
    const width = label.width + padX * 2;
    const height = label.height + padY * 2;
    const input = await sharp(shape(width, height, Math.round(height / 2), chip)).composite([{ input: label.input, left: padX, top: padY }]).png().toBuffer();
    offer = { input, width, height };
  }
  let price: Piece | null = null;
  if (values.price) {
    const gap = Math.round(px(0.014));
    const parts: Piece[] = [];
    if (values.price.from) parts.push(await line(words.from, body, false, 0.03));
    parts.push(await line(values.price.now, heading, true, 0.055, ink, false, Math.round(maxWidth * 0.62)));
    if (values.price.was) parts.push(await line(values.price.was, body, false, 0.032, ink, true, Math.round(maxWidth * 0.3)));
    price = await row(parts, gap, rtl);
  }
  const text = values.text ? await line(values.text, body, false, 0.036) : null;
  const address = values.storeAddress ? await line(values.storeAddress, body, false, 0.03) : null;
  // Each way to reach the business is a chip: its sign, a small label and the value in bold.
  const reach = (sign: ReachSign, value: string) => reachChip(sign, value, { family: body, ink, disc: chip, discInk: chipInk, size: px(0.03), maxWidth, rtl });
  const whatsapp = values.whatsapp ? await reach("whatsapp", values.whatsapp) : null;
  const phone = values.phone ? await reach("phone", values.phone) : null;
  const place = values.place ? await reach("place", values.place) : null;
  return { name, offer, price, text, address, whatsapp, phone, place };
}

export const present = (list: Array<Piece | null>): Piece[] => list.filter((piece): piece is Piece => piece !== null);
const hasAny = (values: MarkValues): boolean => Object.values(values).some((value) => value !== undefined && value !== null && value !== "");

/**
 * Puts the values on a picture, at the bottom: as a band across it (what the piece is and how to
 * reach the store at the start of the line, the offer and the price at its end) or as a card in
 * the corner at the end of the line. The picture keeps its size; the answer is a PNG. With no
 * value the picture comes back as it was.
 */
export async function withMarks(picture: Buffer, marks: { values: MarkValues; palette: MarkPalette; fonts: MarkFonts; language: MarkLanguage; place: MarkPlace }): Promise<Buffer> {
  if (!hasAny(marks.values)) return picture;
  try {
    const read = () => sharp(picture, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" });
    const { width, height } = await read().metadata();
    const side = Math.min(width, height);
    const margin = Math.round(side * LOGO_MARK.margin);
    const gap = Math.round(side * 0.014);
    const rtl = marks.language === "ar";
    const start = rtl ? "right" : "left";
    const end = rtl ? "left" : "right";

    if (marks.place === "corner") {
      const pad = Math.round(side * 0.03);
      const inner = Math.round(width * 0.5) - pad * 2;
      const drawn = await pieces(marks.values, marks, side, inner, 0.9);
      const block = (await stack(present([drawn.offer, drawn.name, drawn.price, drawn.text, drawn.address, drawn.whatsapp, drawn.phone, drawn.place]), gap, start))!;
      const card = { width: block.width + pad * 2, height: block.height + pad * 2 };
      const ground = await sharp(shape(card.width, card.height, Math.round(side * 0.025), marks.palette.ground)).composite([{ input: block.input, left: pad, top: pad }]).png().toBuffer();
      return await read()
        .composite([{ input: ground, left: rtl ? margin : width - margin - card.width, top: height - postSpace(width, height).bottom - card.height }])
        .png()
        .toBuffer();
    }

    const inner = width - margin * 2;
    // Two columns share the band only when both have something: the start takes the larger part.
    const twoSided = Boolean((marks.values.productName || marks.values.text || marks.values.storeAddress || marks.values.whatsapp || marks.values.phone || marks.values.place) && (marks.values.offer || marks.values.price));
    const leadDrawn = await pieces({ productName: marks.values.productName, text: marks.values.text, storeAddress: marks.values.storeAddress, whatsapp: marks.values.whatsapp, phone: marks.values.phone, place: marks.values.place }, marks, side, twoSided ? Math.round(inner * 0.56) : inner, 1);
    const sideDrawn = await pieces({ offer: marks.values.offer, price: marks.values.price }, marks, side, twoSided ? Math.round(inner * 0.4) : inner, 1);
    // How to reach the business, two to a line: the web address and WhatsApp, then the phone and where it is.
    const reach = present([leadDrawn.address, leadDrawn.whatsapp]);
    const reachMore = present([leadDrawn.phone, leadDrawn.place]);
    const lead = await stack(present([leadDrawn.name, leadDrawn.text, reach.length > 0 ? await row(reach, Math.round(side * 0.03), rtl) : null, reachMore.length > 0 ? await row(reachMore, Math.round(side * 0.03), rtl) : null]), gap, start);
    const tail = await stack(present([sideDrawn.offer, sideDrawn.price]), gap, end);
    // A contact line wider than its column goes on two lines.
    const leadFits = lead && lead.width <= (twoSided ? Math.round(inner * 0.56) : inner) ? lead : await stack(present([leadDrawn.name, leadDrawn.text, leadDrawn.address, leadDrawn.whatsapp, leadDrawn.phone, leadDrawn.place]), gap, start);
    const bandHeight = Math.max(leadFits?.height ?? 0, tail?.height ?? 0) + margin * 2;
    const top = height - bandHeight;
    const centred = (piece: Piece) => top + Math.round((bandHeight - piece.height) / 2);
    const layers = [
      { input: shape(width, bandHeight, 0, marks.palette.ground), left: 0, top },
      ...(leadFits ? [{ input: leadFits.input, left: rtl ? width - margin - leadFits.width : margin, top: centred(leadFits) }] : []),
      ...(tail ? [{ input: tail.input, left: rtl ? margin : width - margin - tail.width, top: centred(tail) }] : []),
    ];
    return await read().composite(layers).png().toBuffer();
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

/**
 * A video's end card: a full frame in the brand's ground colour with the logo and the values one
 * under the other, centred. The answer is a PNG of exactly `width` by `height`, with no
 * transparency. `logo`: its files, or null to leave it off.
 */
export async function endCard(card: { width: number; height: number; values: MarkValues; logo: { main: Buffer; dark: Buffer | null } | null; palette: MarkPalette; fonts: MarkFonts; language: MarkLanguage }): Promise<Buffer> {
  try {
    const { width, height } = card;
    const side = Math.min(width, height);
    const inner = Math.round(width * 0.84);
    const drawn = await pieces(card.values, card, side, inner, 1.5);
    let logo: Piece | null = null;
    if (card.logo) {
      // On a dark ground the logo for dark backgrounds is the one shown, when there is one.
      const mark = card.logo.dark && readableOn(card.palette.ground) === "#FFFFFF" ? card.logo.dark : card.logo.main;
      const { data, info } = await sharp(mark, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" })
        .rotate()
        .resize({ width: Math.round(width * 0.5), height: Math.round(height * 0.18), fit: "inside" })
        .png()
        .toBuffer({ resolveWithObject: true });
      logo = { input: data, width: info.width, height: info.height };
    }
    const block = await stack(present([logo, drawn.name, drawn.offer, drawn.price, drawn.text, drawn.address, drawn.whatsapp, drawn.phone, drawn.place]), Math.round(side * 0.04), "centre");
    const canvas = sharp({ create: { width, height, channels: 3, background: card.palette.ground } });
    if (!block) return await canvas.removeAlpha().png().toBuffer();
    // A block taller than the frame is brought down to it, whole.
    const fitted = block.height > height * 0.88 || block.width > width * 0.92 ? await sharp(block.input).resize({ width: Math.round(width * 0.92), height: Math.round(height * 0.88), fit: "inside" }).png().toBuffer({ resolveWithObject: true }) : null;
    const piece = fitted ? { input: fitted.data, width: fitted.info.width, height: fitted.info.height } : block;
    return await canvas
      .composite([{ input: piece.input, left: Math.round((width - piece.width) / 2), top: Math.round((height - piece.height) / 2) }])
      .removeAlpha()
      .png()
      .toBuffer();
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

/**
 * The logo alone on a see-through frame of a video's size, at the one place a logo sits on a
 * picture (`LOGO_MARK`): what is laid over every frame of the video. `frame`: the video's first
 * picture, which decides between the logo and the one for dark backgrounds, as on a picture.
 */
export async function logoOverlay(frame: Buffer, logo: { main: Buffer; dark: Buffer | null; side?: LogoSide }, width: number, height: number): Promise<Buffer> {
  try {
    const side = logo.side ?? "left";
    const spot = logoSpot(width, height, side);
    let mark = logo.main;
    if (logo.dark) {
      const ground = await sharp(frame, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).resize({ width, height, fit: "cover" }).extract(spot).flatten({ background: "#ffffff" }).greyscale().stats();
      if ((ground.channels[0]?.mean ?? 255) < 128) mark = logo.dark;
    }
    return await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([await logoLayer(mark, spot, side)])
      .png()
      .toBuffer();
  } catch (error) {
    throw new UnreadableImage(error);
  }
}
