/**
 * A post laid out as a designed piece (docs/features/ai-media.md, A designed post): the picture in
 * a shaped window, its words on a ground of the brand's colour beside it, the offer on a sticker
 * and how to reach the business along the bottom. The shapes and places are a design's
 * (post-design.ts); a campaign's look says which designs it is laid in and how loud
 * (`PostLayout`), and the pictures of a set take them in turn. Words are never on the picture
 * itself, so nothing is written over the subject and every line reads. Drawn by plain image work,
 * never by a model.
 */
import { contrast, readableOn } from "@orvistra/templates";
import sharp from "sharp";
import { MAX_IMAGE_PIXELS } from "./file-rules";
import { logoLayer, type LogoSide, logoSpot, UnreadableImage } from "./image-processing";
import { fontToDraw } from "./picture-fonts";
import { drawLine, MARK_WORDS, type MarkFonts, type MarkLanguage, type MarkPalette, type MarkValues, type Piece, present, reachChip, type ReachSign, row, stack } from "./picture-marks";
import { type Box, type DesignColours, planDesign, type PostDesign, type PostTone, wordsFirst } from "./post-design";

/** How a set's posts are laid: one for every picture of a campaign, from its look (campaign-styles.ts). */
export interface PostLayout {
  /** The design a set's first picture always takes, where the set has an opening post (a campaign's). */
  opening?: PostDesign;
  /** The designs its pictures take in turn, the first picture the first. */
  designs: readonly PostDesign[];
  tone: PostTone;
  /** What the words stand on: the brand's main colour, a pale tint of it, or a near-black shade of it. */
  ground: "main" | "pale" | "night";
  /** The edge the words keep: the start of the line (the right in Arabic), or the middle. */
  align: "start" | "centre";
  bold: boolean;
  /** Latin words in capitals. Arabic has none. */
  caps: boolean;
}
export const POST_LAYOUT_DEFAULT: PostLayout = { designs: ["slant", "arch", "wave"], tone: "calm", ground: "main", align: "start", bold: true, caps: false };

/** The design of the picture at this place of its set, from 1, when none was picked: the opening one first where the layout has one, then the layout's own in turn. */
export const designAt = (layout: PostLayout, picture: number): PostDesign => {
  const place = Math.max(1, Math.floor(picture));
  if (layout.opening) return place === 1 ? layout.opening : layout.designs[(place - 2) % layout.designs.length]!;
  return layout.designs[(place - 1) % layout.designs.length]!;
};

/** The design a picture is laid in: a set's opening design always, else the one picked for it, else its turn. */
export const designOf = (layout: PostLayout, picture: number, picked?: PostDesign | null): PostDesign => (layout.opening && Math.floor(picture) <= 1 ? layout.opening : (picked ?? designAt(layout, picture)));

/**
 * The ground of the picture at this place of its set: the look's own, and every second picture
 * the other of the brand's two (its main colour and its paper colour), so a set's posts are not
 * one block of colour. A night ground alternates with the main colour.
 */
export const groundAt = (layout: PostLayout, picture: number): PostLayout["ground"] => (Math.max(1, Math.floor(picture)) % 2 === 1 ? layout.ground : layout.ground === "main" ? "pale" : "main");

/** The side the logo keeps: the corner a line starts at, in every layout, so a window never has to make room for it in the middle. */
export const logoSideOf = (language: MarkLanguage): LogoSide => (language === "ar" ? "right" : "left");

const HEADLINE_LINES_MAX = 3;
/** From one line of a headline to the next, in letter sizes. Arabic marks above and below the letters need a little more. */
const LINE_PITCH = { ar: 1.35, en: 1.08 } as const;
/** The headline's letters by tone, as a share of the picture's shorter side. */
const HEADLINE_SIZE: Record<PostTone, number> = { loud: 0.125, calm: 0.112, elite: 0.092, tech: 0.108 };
/** How far a shape's colour must stand off its ground to be seen, and a line of words to be read. */
const SHAPE_CONTRAST = 3;
/** The least the brand's accent must differ from a ground to be kept on it, as a shape or as very large letters. */
const ACCENT_CONTRAST = 2.2;
const TEXT_CONTRAST = 4.5;
/** The offer's sticker leans this far, in degrees. */
const STICKER_TILT = 9;

const escape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const channels = (hex: string): number[] => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
/** `share` of the way from one colour to another. */
export const mixed = (from: string, to: string, share: number): string => {
  const [a, b] = [channels(from), channels(to)];
  return `#${a.map((channel, index) => Math.round(channel + (b[index]! - channel) * share).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
};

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

interface BlockLook {
  family: string;
  bold: boolean;
  size: number;
  color: string;
  /** The colour of the last line, when there are several: a headline in two colours. */
  lastColor?: string;
  maxWidth: number;
  maxLines?: number;
  /** Several words go on two lines even when one would hold them, so they are drawn large. */
  stacked?: boolean;
  /** Room between letters, as a share of their size. Latin only: Arabic letters join. */
  spacing?: number;
  align: "left" | "right" | "centre";
  rtl: boolean;
}

/** Several words as one block: as few lines as fit at its size, evenly broken; smaller only when the most lines do not. */
async function block(text: string, look: BlockLook): Promise<Piece> {
  const render = async (lines: string[], size: number, pitch: number | null): Promise<Piece> => {
    // The text renderer turns "left" and "right" around for a line that reads from the right.
    const align = look.rtl && look.align !== "centre" ? (look.align === "right" ? "left" : "right") : look.align;
    const spans = lines.map((line, index) => `<span foreground="${lines.length > 1 && index === lines.length - 1 ? (look.lastColor ?? look.color) : look.color}">${escape(line)}</span>`).join("\n");
    const { data, info } = await sharp({ text: { text: `<span${pitch === null ? "" : ` line_height="${pitch.toFixed(3)}"`}${look.spacing && !look.rtl ? ` letter_spacing="${String(Math.round(size * look.spacing * 1024))}"` : ""}>${spans}</span>`, font: `${look.family}${look.bold ? " Bold" : ""} ${String(Math.max(8, Math.round(size)))}`, rgba: true, dpi: 72, align } })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { input: data, width: info.width, height: info.height };
  };
  const draw = async (lines: string[], size: number): Promise<Piece> => {
    if (lines.length === 1) return render(lines, size, null);
    // A font brings its own space between lines, some twice what a headline takes: it is measured, then set.
    const own = ((await render(["ا", "ا"], size, null)).height - (await render(["ا"], size, null)).height) / size;
    return render(lines, size, Math.min(1, LINE_PITCH[look.rtl ? "ar" : "en"] / Math.max(own, 0.1)));
  };
  let kept: { lines: string[]; piece: Piece } | null = null;
  for (let count = look.stacked && text.trim().split(/\s+/).length >= 4 ? 2 : 1; count <= (look.maxLines ?? HEADLINE_LINES_MAX); count += 1) {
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

const svgPiece = async (width: number, height: number, inner: string): Promise<Piece> => ({
  input: await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}">${inner}</svg>`)).png().toBuffer(),
  width,
  height,
});

/** A piece with a soft light of one colour around its own shape, as lit letters have. */
async function glowing(piece: Piece, colour: string, reach: number): Promise<Piece> {
  const pad = Math.ceil(reach * 3);
  const [width, height] = [piece.width + pad * 2, piece.height + pad * 2];
  const [r, g, b] = channels(colour);
  // Step by step: the library runs a chain's steps in its own order, not the order written.
  const shape = await sharp(piece.input).ensureAlpha().extractChannel("alpha").png().toBuffer();
  const room = await sharp(shape).extend({ top: pad, bottom: pad, left: pad, right: pad, background: "#000000" }).png().toBuffer();
  const alpha = await sharp(room).blur(Math.max(0.5, reach)).extractChannel(0).png().toBuffer();
  const light = await sharp({ create: { width, height, channels: 3, background: { r: r!, g: g!, b: b! } } }).joinChannel(alpha).png().toBuffer();
  return { input: await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: light }, { input: light }, { input: piece.input, left: pad, top: pad }]).png().toBuffer(), width, height };
}

/** The colour in the middle of a picture, as a hex: the mean of a small part of it. */
async function middleColour(picture: Buffer): Promise<string> {
  const meta = await sharp(picture).metadata();
  const [width, height] = [meta.width ?? 1, meta.height ?? 1];
  const part = { left: Math.floor(width * 0.4), top: Math.floor(height * 0.35), width: Math.max(1, Math.floor(width * 0.2)), height: Math.max(1, Math.floor(height * 0.2)) };
  const { channels } = await sharp(picture).extract(part).removeAlpha().stats();
  return `#${channels.slice(0, 3).map((channel) => Math.round(channel.mean).toString(16).padStart(2, "0")).join("")}`;
}

/** A piece on a slanted tag: a filled box leaning the way the line reads. */
async function tag(label: Piece, padX: number, padY: number, fill: string, rtl: boolean): Promise<Piece> {
  const lean = Math.round((label.height + padY * 2) * 0.32);
  const [width, height] = [label.width + padX * 2 + lean, label.height + padY * 2];
  const points = rtl ? `0,0 ${String(width - lean)},0 ${String(width)},${String(height)} ${String(lean)},${String(height)}` : `${String(lean)},0 ${String(width)},0 ${String(width - lean)},${String(height)} 0,${String(height)}`;
  const shape = await svgPiece(width, height, `<polygon points="${points}" fill="${fill}"/>`);
  return { input: await sharp(shape.input).composite([{ input: label.input, left: padX + Math.round(lean / 2), top: padY }]).png().toBuffer(), width, height };
}

/** A piece leaning forward, as italic letters do. Latin only: Arabic letters are not leant. */
async function leaning(piece: Piece): Promise<Piece> {
  const lean = 0.16;
  const width = piece.width + Math.ceil(piece.height * lean);
  const input = await sharp(piece.input).affine([[1, -lean], [0, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 }, odx: piece.height * lean }).png().toBuffer();
  const meta = await sharp(input).metadata();
  return { input, width: meta.width ?? width, height: meta.height ?? piece.height };
}

/** A piece on a pill: filled, or only outlined. */
async function pill(label: Piece, padX: number, padY: number, paint: { fill: string } | { stroke: string; size: number }): Promise<Piece> {
  const [width, height] = [label.width + padX * 2, label.height + padY * 2];
  const inset = "stroke" in paint ? paint.size / 2 : 0;
  const shape = await svgPiece(width, height, `<rect x="${String(inset)}" y="${String(inset)}" width="${String(width - inset * 2)}" height="${String(height - inset * 2)}" rx="${String(height / 2 - inset)}" ${"fill" in paint ? `fill="${paint.fill}"` : `fill="none" stroke="${paint.stroke}" stroke-width="${String(paint.size)}"`}/>`);
  return { input: await sharp(shape.input).composite([{ input: label.input, left: padX, top: padY }]).png().toBuffer(), width, height };
}

/** The offer on a round sticker with a cut edge, leaning a little. */
async function sticker(offer: string, size: number, look: { family: string; fill: string; ink: string; rtl: boolean }): Promise<Piece> {
  const r = size / 2;
  const points = Array.from({ length: 56 }, (_, index) => {
    const reach = index % 2 === 0 ? r : r * 0.93;
    const angle = (index / 56) * Math.PI * 2;
    return `${(r + Math.cos(angle) * reach).toFixed(1)},${(r + Math.sin(angle) * reach).toFixed(1)}`;
  }).join(" ");
  const disc = await svgPiece(size, size, `<polygon points="${points}" fill="${look.fill}"/><circle cx="${String(r)}" cy="${String(r)}" r="${String(r * 0.8)}" fill="none" stroke="${look.ink}" stroke-opacity="0.45" stroke-width="${String(Math.max(1, size * 0.012))}" stroke-dasharray="${String(size * 0.03)} ${String(size * 0.025)}"/>`);
  let words = await block(offer, { family: look.family, bold: true, size: size * 0.2, color: look.ink, maxWidth: size * 0.66, align: "centre", rtl: look.rtl });
  if (words.height > size * 0.56) {
    const fitted = await sharp(words.input).resize({ height: Math.round(size * 0.56) }).png().toBuffer({ resolveWithObject: true });
    words = { input: fitted.data, width: fitted.info.width, height: fitted.info.height };
  }
  const flat = await sharp(disc.input).composite([{ input: words.input, left: Math.round((size - words.width) / 2), top: Math.round((size - words.height) / 2) }]).png().toBuffer();
  const { data, info } = await sharp(flat).rotate(look.rtl ? STICKER_TILT : -STICKER_TILT, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer({ resolveWithObject: true });
  return { input: data, width: info.width, height: info.height };
}

/** A colour dark enough to be a night ground: white words read on it with room to spare. */
const isDark = (colour: string): boolean => contrast(colour, "#FFFFFF") >= 8;

/**
 * The colours a design is drawn in, all the identity's own: the ground is its main colour, its
 * background (`pale`) or its dark colour (`night`: the main colour or the text colour when one of
 * them is dark, else a deep shade of the main colour, since a brand with no dark colour still
 * needs one there); the words are the main colour or the text colour, whichever reads; the accent
 * is the first of the accent, the main and the text colour that is seen on that ground. Only the
 * shade that gives a ground depth, and a hairline, are worked out from them.
 */
export function designColours(palette: MarkPalette, ground: PostLayout["ground"]): DesignColours & { ink: string; accentInk: string } {
  const main = palette.ground;
  const base = ground === "pale" ? palette.paper : ground === "night" ? ([main, palette.text].find(isDark) ?? mixed("#05070F", main, 0.2)) : main;
  const ink = ground === "main" ? palette.ink : [main, palette.text].find((colour) => contrast(colour, base) >= TEXT_CONTRAST) ?? readableOn(base);
  // The brand's own accent is kept wherever it can be told from the ground at all: it is drawn only as shapes and very large letters. Below that, the first of the main and the text colours that stands out.
  const accent = contrast(palette.accent, base) >= ACCENT_CONTRAST ? palette.accent : ([main, palette.text].find((colour) => contrast(colour, base) >= SHAPE_CONTRAST) ?? ink);
  const depth = (share: number) => mixed(base, readableOn(base) === "#FFFFFF" ? "#FFFFFF" : main === base ? "#000000" : main, share);
  return { ground: base, glow: contrast(main, base) >= 1.3 ? main : depth(0.22), tone: depth(0.1), accent, line: mixed(base, ink, 0.55), ink, accentInk: readableOn(accent) };
}

/**
 * Lays a post out. The headline is the free line, else the offer, else the product's name; the
 * name stands small above it when it is not the headline, the price under it, the offer on a
 * sticker (a thin pill in an elite layout), and how to reach the business along the bottom. The
 * answer is a PNG of `size`, the post's own (the picture's when none is given: the picture may be
 * made in another shape, close to its window's). `logo`: the logo that will be put on it, whose
 * place is kept clear and given a white plate where the ground is under it. `picture`: its place
 * in its set, from 1, which says its design when none was picked (`design`).
 */
export async function withHeadline(picture: Buffer, post: { values: MarkValues; palette: MarkPalette; fonts: MarkFonts; language: MarkLanguage; layout: PostLayout; logo: Buffer | null; picture?: number; design?: PostDesign | null; size?: readonly [number, number] }): Promise<Buffer> {
  const { layout, language } = post;
  const { text, offer, productName, price, storeAddress, whatsapp, phone, place } = post.values;
  const head = text ?? offer ?? productName ?? null;
  try {
    const art = await sharp(picture, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).flatten({ background: "#ffffff" }).png().toBuffer();
    const drawn = await sharp(art).metadata();
    const [width, height] = post.size ?? [drawn.width, drawn.height];
    const side = Math.min(width, height);
    const rtl = language === "ar";
    const elite = layout.tone === "elite";
    /** Nothing shouts: the offer is a pill among the words, not a sticker. */
    const design = designOf(layout, post.picture ?? 1, post.design);
    const podium = design === "podium";
    // A podium has its offer on a slanted tag with the headline; the quiet tones on a pill among the words; the others on a sticker.
    const typed = wordsFirst(design);
    const quietOffer = typed || podium || elite || layout.tone === "tech";
    // A post of words is written on its backdrop, which is asked for in the brand's main colour whatever the look's ground.
    const chosen = designColours(post.palette, typed ? "main" : groundAt(layout, post.picture ?? 1));
    // The cloud under its words is the backdrop's own colour as it was drawn, which is seldom exactly the brand's: so it cannot be seen.
    const colours = typed ? { ...chosen, ground: await middleColour(picture) } : chosen;
    const { ink, accent, accentInk } = colours;

    const logoSide = logoSideOf(language);
    let logoBox: Box | null = null;
    if (post.logo) {
      const layer = await logoLayer(post.logo, logoSpot(width, height, logoSide), logoSide);
      const meta = await sharp(layer.input).metadata();
      logoBox = { left: layer.left, top: layer.top, width: meta.width, height: meta.height };
    }
    const plan = planDesign(design, width, height, { rtl, tone: layout.tone, logo: logoBox, centred: layout.align === "centre", colours });
    const svg = (inner: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}">${inner}</svg>`);

    // The picture fills its window, cut to the window's shape.
    // A slant's and a wave's panel lies over the lower edge of the picture, where a tall subject's foot often is (asking the model to keep it higher does not hold). So the picture is shown a little smaller, kept to its top, and its setting carried on by its own mirror at the sides and under it, which the panel mostly covers.
    const panelled = (design === "slant" || design === "wave") && plan.window.top === 0 && plan.window.width === width;
    const meta = await sharp(art).metadata();
    const source = panelled ? await sharp(art).extend({ left: Math.round((meta.width ?? width) * 0.09), right: Math.round((meta.width ?? width) * 0.09), bottom: Math.round((meta.height ?? height) * 0.2), extendWith: "mirror" }).png().toBuffer() : art;
    const fitted = await sharp(source).resize({ width: plan.window.width, height: plan.window.height, fit: "cover", position: panelled ? "top" : "centre" }).png().toBuffer();
    let shown = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: fitted, left: plan.window.left, top: plan.window.top }]).png().toBuffer();
    if (plan.mask) shown = await sharp(shown).composite([{ input: svg(plan.mask), blend: "dest-in" }]).png().toBuffer();
    const layers: sharp.OverlayOptions[] = [{ input: shown, left: 0, top: 0 }];
    if (plan.over !== "") layers.push({ input: svg(plan.over), left: 0, top: 0 });
    // The logo stands on a white plate, so it reads on any colour and any picture.
    if (logoBox) {
      const pad = Math.round(side * 0.018);
      layers.push({ input: svg(`<rect x="${String(logoBox.left - pad)}" y="${String(logoBox.top - pad)}" width="${String(logoBox.width + pad * 2)}" height="${String(logoBox.height + pad * 2)}" rx="${String(pad)}" fill="#FFFFFF"/>`), left: 0, top: 0 });
    }

    const [heading, body] = await Promise.all([fontToDraw(post.fonts.heading), fontToDraw(post.fonts.body)]);
    const align = plan.centred ? "centre" : rtl ? "right" : "left";
    const words = MARK_WORDS[language];
    const box = plan.words;
    /** Everything written, at a scale: what is said, and the line along the bottom. */
    const build = async (scale: number): Promise<{ top: Piece | null; main: Piece | null; foot: Piece | null; gap: number }> => {
      const px = (share: number) => side * share * scale;
      const gap = Math.round(px(rtl ? 0.03 : 0.024));
      const line = (said: string, family: string, bold: boolean, share: number, color = ink, strike = false, maxWidth = box.width) => drawLine(said, { family, bold, size: px(share), color, maxWidth, strike });
      const said = layout.caps && !rtl && head !== null ? head.toUpperCase() : head;
      const kicker = productName !== undefined && head !== productName ? await line(rtl ? productName : productName.toUpperCase(), body, true, 0.032, contrast(accent, colours.ground) >= TEXT_CONTRAST ? accent : ink) : null;
      const flat = said === null ? null : await block(said, { family: heading, bold: layout.bold || typed, size: px((typed ? 0.17 : HEADLINE_SIZE[layout.tone]) * (box.width < side * 0.6 ? 0.8 : 1)), color: ink, ...(elite || layout.tone === "tech" ? {} : { lastColor: accent }), maxWidth: (plan.head ?? box).width, align, rtl, stacked: true, ...(elite ? { spacing: 0.06 } : {}) });
      // On a stage a tech layout's headline is lit from within.
      const title = flat !== null && plan.head && layout.tone === "tech" ? await glowing(flat, accent, px(0.012)) : flat;
      const rule = title === null ? null : await svgPiece(Math.round(px(elite ? 0.2 : 0.13)), Math.max(2, Math.round(px(elite ? 0.004 : 0.012))), `<rect width="100%" height="100%" rx="${String(px(0.006))}" fill="${accent}"/>`);
      let cost: Piece | null = null;
      if (price) {
        const parts: Piece[] = [];
        if (price.from) parts.push(await line(words.from, body, false, 0.03));
        parts.push(await line(price.now, heading, !elite, elite ? 0.058 : 0.07, elite && contrast(accent, colours.ground) >= TEXT_CONTRAST ? accent : ink, false, Math.round(box.width * 0.6)));
        if (price.was) parts.push(await line(price.was, body, false, 0.034, colours.line, true, Math.round(box.width * 0.3)));
        cost = await row(parts, Math.round(px(0.016)), rtl);
      }
      // An elite layout shouts nothing: its offer is a thin pill among the words.
      // A podium's tag is the accent's; a post of words has the same, as large as its second line.
      const tagged = (podium || typed) && offer !== undefined && head !== offer ? await tag(await line(offer, heading, true, typed ? 0.05 : 0.046, accentInk, false, box.width - Math.round(px(0.12))), Math.round(px(typed ? 0.045 : 0.04)), Math.round(px(typed ? 0.02 : 0.018)), accent, rtl) : null;
      const quiet = !podium && !typed && quietOffer && offer !== undefined && head !== offer ? await pill(await line(offer, body, !elite, 0.03, elite ? ink : accentInk, false, box.width - Math.round(px(0.08))), Math.round(px(0.03)), Math.round(px(0.012)), elite ? { stroke: ink, size: Math.max(1.5, px(0.003)) } : { fill: accent }) : null;
      const set = podium && title && !rtl ? await leaning(title) : title;
      const top = plan.head ? await stack(present([kicker, set, tagged]), gap, align) : null;
      const main = await stack(present(plan.head ? [cost, quiet] : typed ? [kicker, title, tagged, cost] : [kicker, title, rule, cost, quiet]), gap, align);

      const address = storeAddress ? await pill(await line(storeAddress, body, true, 0.032, quietOffer ? ink : accentInk, false, box.width - Math.round(px(0.08))), Math.round(px(0.028)), Math.round(px(0.012)), quietOffer ? { stroke: elite ? ink : accent, size: Math.max(1.5, px(0.003)) } : { fill: accent }) : null;
      const chip = (sign: ReachSign, value: string) => reachChip(sign, value, { family: body, ink, disc: accent, discInk: quietOffer ? colours.ground : accentInk, outlined: elite, size: px(0.034), maxWidth: box.width, rtl });
      const reach = present([whatsapp ? await chip("whatsapp", whatsapp) : null, phone ? await chip("phone", phone) : null, place ? await chip("place", place) : null]);
      const one = present([address, ...reach]);
      const along = one.length > 0 ? await row(one, Math.round(px(0.035)), rtl, true) : null;
      const lower = reach.length > 0 ? await row(reach, Math.round(px(0.035)), rtl, true) : null;
      const foot = along === null || along.width <= box.width ? along : await stack(present([address, lower !== null && lower.width <= box.width ? lower : await stack(reach, Math.round(gap * 0.5), align)]), Math.round(gap * 0.6), align);
      return { top, main, foot, gap: Math.round(gap * 1.4) };
    };
    const needs = (made: { top: Piece | null; main: Piece | null; foot: Piece | null; gap: number }) => ({ height: (made.main?.height ?? 0) + (made.foot?.height ?? 0) + (made.main && made.foot ? made.gap : 0), width: Math.max(made.main?.width ?? 0, made.foot?.width ?? 0) });
    // Drawn at full size where it fits; else a little smaller each time, so no more is given up than the room asks.
    const fits = (each: { top: Piece | null; main: Piece | null; foot: Piece | null; gap: number }) => needs(each).height <= box.height && needs(each).width <= box.width && (!each.top || !plan.head || (each.top.height <= plan.head.height && each.top.width <= plan.head.width));
    let scale = 1;
    let made = await build(scale);
    for (let turn = 0; turn < 12 && !fits(made); turn += 1) {
      scale *= 0.9;
      made = await build(scale);
    }
    const leftOf = (piece: Piece) => Math.max(0, align === "left" ? box.left : align === "right" ? box.left + box.width - piece.width : box.left + Math.round((box.width - piece.width) / 2));
    const footTop = made.foot ? box.top + box.height - made.foot.height : box.top + box.height;
    if (made.top && plan.head) layers.push({ input: made.top.input, left: Math.max(0, plan.head.left + Math.round((plan.head.width - made.top.width) / 2)), top: Math.max(0, plan.head.top + Math.round((plan.head.height - made.top.height) / 2)) });
    if (made.main) {
      // What is said stands in the middle of the room it has, a little above it.
      const room = footTop - (made.foot ? made.gap : 0) - box.top;
      layers.push({ input: made.main.input, left: leftOf(made.main), top: Math.max(0, box.top + Math.round(Math.max(0, room - made.main.height) * 0.4)) });
    }
    if (made.foot) {
      if (elite) layers.push({ input: svg(`<rect x="${String(box.left)}" y="${String(footTop - Math.round(made.gap * 0.5))}" width="${String(box.width)}" height="${String(Math.max(1.5, side * 0.003))}" fill="${colours.line}"/>`), left: 0, top: 0 });
      layers.push({ input: made.foot.input, left: leftOf(made.foot), top: footTop });
    }
    if (!quietOffer && offer !== undefined && head !== offer) {
      const badge = await sticker(offer, plan.sticker.size, { family: heading, fill: accent, ink: accentInk, rtl });
      layers.push({ input: badge.input, left: Math.max(0, Math.min(width - badge.width, plan.sticker.x - Math.round(badge.width / 2))), top: Math.max(0, Math.min(height - badge.height, plan.sticker.y - Math.round(badge.height / 2))) });
    }

    const ground = plan.under === "" ? sharp({ create: { width, height, channels: 3, background: colours.ground } }) : sharp(svg(plan.under));
    return await ground.composite(layers).removeAlpha().png().toBuffer();
  } catch (error) {
    throw new UnreadableImage(error);
  }
}
