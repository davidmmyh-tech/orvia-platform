/**
 * The designs a post is laid out in (docs/features/ai-media.md, A designed post): where the
 * picture's window is and its shape, the coloured ground the words stand on, the shapes drawn
 * around them and where the offer's sticker goes, for a picture of any shape and for both
 * directions of writing. Geometry only: it draws nothing and reads no file. Everything is worked
 * out for a line that starts at the left and mirrored for Arabic. Pure.
 */
import { postSpace } from "./image-processing";

export const POST_DESIGNS = ["slant", "wave", "arch", "circle", "frame", "cut", "stage", "podium", "type"] as const;
/** The design made of words: no product and no subject, the headline in the middle of a decorated backdrop. */
export const wordsFirst = (design: PostDesign): boolean => design === "type";
/** The designs whose picture runs across the whole post, between a headline above it and the rest under it. */
export const acrossPost = (design: PostDesign): boolean => design === "stage" || design === "podium";
export type PostDesign = (typeof POST_DESIGNS)[number];
/**
 * What each design is, and what it suits: told to the Team chat, which picks one for a picture
 * (`on.design`), and the same list a person picks from.
 */
export const POST_DESIGN_NOTES: Record<PostDesign, string> = {
  slant: "the picture above a slanted panel of the brand's colour that holds the words; energetic, for offers and launches",
  wave: "the picture above a panel with a soft curved edge; friendly, for food, home and everyday products",
  arch: "the picture in an arched window on the brand's colour, the words centred under it; classic and elegant, for fashion, beauty, gifts and occasions",
  circle: "the picture in a round window with a ring; playful, for one small product, food and drinks",
  frame: "the picture in a rounded frame with the words under it; clean and tidy, for any product",
  cut: "the picture in a window with cut corners and bracket lines; technical, for electronics and tools",
  podium: "the product on a white round stand against a backdrop of the brand's own colour, which runs into the post's ground, a leaning headline above it with the offer on a slanted tag; a bold catalogue advertisement, for one product on sale, electronics, gadgets and household goods",
  type: "no product at all: the headline very large on a brushed patch in the middle of a decorated backdrop in the brand's colours, the offer on a ribbon under it; for a picture with no product: a sale, an announcement, a greeting for an occasion (Ramadan, Eid, Christmas, Mother's Day), whose signs decorate the backdrop",
  stage: "the picture runs across the whole post and melts into the brand's colour above and under it, the headline above the subject and the rest under it; dramatic, for one hero product, a sale or a launch",
};

/** How a design is drawn: `loud` (thick shapes, a burst for the offer), `calm`, `elite` (hairlines, light letters, nothing shouting) or `tech` (thin bright lines, a grid and a glow on a dark ground). */
export const POST_TONES = ["loud", "calm", "elite", "tech"] as const;
export type PostTone = (typeof POST_TONES)[number];

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface DesignColours {
  /** What the words stand on. */
  ground: string;
  /** A shade of the ground, for shapes that give it depth. */
  tone: string;
  accent: string;
  /** Hairlines. */
  line: string;
  /** The light a tech design has behind its words. */
  glow: string;
}
export interface DesignPlan {
  /** SVG drawn first, under the picture. */
  under: string;
  /** SVG whose painted part is the picture's window; null when the window is its whole box. */
  mask: string | null;
  /** The box the picture fills. */
  window: Box;
  /** SVG drawn over the picture. */
  over: string;
  /** Where the words go. */
  words: Box;
  /** Where the headline goes when it stands apart from the rest, above the subject. */
  head?: Box;
  centred: boolean;
  /** The middle of the offer's sticker, and its width. */
  sticker: { x: number; y: number; size: number };
}

/**
 * The shape the picture itself is best made in for a design on a post of this size: close to its
 * window's, so the window cuts little of it. A window across a square or a portrait post is wide;
 * a round or an arched one, and any window of a tall or a wide post, is close to square. A stage
 * has no window: its picture is the whole post, in the post's own shape (null).
 */
export function artShape(design: PostDesign, width: number, height: number): "square" | "wide" | null {
  // A stage's picture is a band across the post: wide on a square or a portrait post, and the post's own shape (null) on a wide one.
  // A backdrop is the whole post, in the post's own shape.
  if (wordsFirst(design)) return null;
  if (acrossPost(design)) return width > height * 1.25 ? null : height > width * 1.5 ? "square" : "wide";
  if (width > height * 1.25 || height > width * 1.6) return "square";
  return design === "arch" || design === "circle" ? "square" : "wide";
}

const n = (value: number): string => String(Math.round(value * 10) / 10);
const mirrored = (box: Box, width: number): Box => ({ ...box, left: width - box.left - box.width });
const whole = (box: Box): Box => ({ left: Math.round(box.left), top: Math.round(box.top), width: Math.round(box.width), height: Math.round(box.height) });

/** A grid of dots, its top left corner at (x, y). */
const dots = (x: number, y: number, columns: number, rows: number, step: number, fill: string): string =>
  Array.from({ length: columns * rows }, (_, index) => `<circle cx="${n(x + (index % columns) * step)}" cy="${n(y + Math.floor(index / columns) * step)}" r="${n(step * 0.14)}" fill="${fill}"/>`).join("");

/**
 * One design on a picture of this size. `logo`: the box the logo will be in, which the window and
 * the words keep clear of. `centred`: the look's words keep to the middle.
 */
export function planDesign(design: PostDesign, width: number, height: number, o: { rtl: boolean; tone: PostTone; logo: Box | null; centred: boolean; colours: DesignColours }): DesignPlan {
  const [W, H] = [width, height];
  const s = Math.min(W, H);
  const space = postSpace(W, H);
  const e = space.edge;
  const logo = o.logo ? (o.rtl ? mirrored(o.logo, W) : o.logo) : null;
  /** The first line clear of the logo. */
  const below = logo ? logo.top + logo.height + s * 0.035 : space.top;
  const side = W > H * 1.25;
  const tall = H > W * 1.6;
  const c = o.colours;
  const loud = o.tone === "loud";
  const elite = o.tone === "elite";
  const tech = o.tone === "tech";
  const hair = Math.max(1.5, s * 0.003);
  const thick = s * (loud ? 0.022 : 0.009);
  /** The outline around a window: a hairline, a thin bright line, or a band of the accent. */
  const outline = elite ? `fill="none" stroke="${c.accent}" stroke-width="${n(hair * 1.4)}"` : `fill="none" stroke="${c.accent}" stroke-width="${n(tech ? s * 0.006 : thick * 0.6)}"`;
  const fine = elite || tech;
  /** A box with two corners cut, and the lines that bracket the other two. */
  const cut = (box: Box, paint: string): string => {
    const q = s * 0.08;
    const [l, t, r, b] = [box.left, box.top, box.left + box.width, box.top + box.height];
    return `<polygon points="${n(l)},${n(t)} ${n(r - q)},${n(t)} ${n(r)},${n(t + q)} ${n(r)},${n(b)} ${n(l + q)},${n(b)} ${n(l)},${n(b - q)}" ${paint}/>`;
  };
  const brackets = (box: Box): string => {
    const [q, g, len] = [s * 0.08, s * 0.02, s * 0.16];
    const [l, t, r, b] = [box.left, box.top, box.left + box.width, box.top + box.height];
    const size = fine ? Math.max(hair, s * 0.006) : thick * 0.7;
    return `<polyline points="${n(r - q - len)},${n(t - g)} ${n(r - q + g * 0.4)},${n(t - g)} ${n(r + g)},${n(t + q - g * 0.4)} ${n(r + g)},${n(t + q + len)}" fill="none" stroke="${c.accent}" stroke-width="${n(size)}"/><polyline points="${n(l + q + len)},${n(b + g)} ${n(l + q - g * 0.4)},${n(b + g)} ${n(l - g)},${n(b - q + g * 0.4)} ${n(l - g)},${n(b - q - len)}" fill="none" stroke="${c.accent}" stroke-width="${n(size)}"/>`;
  };
  const d = s * 0.2;
  /** The window shares the top with the logo, which keeps the start corner. */
  const head = space.top;
  const full = `<rect width="${n(W)}" height="${n(H)}" fill="${c.ground}"/>`;
  const stroke = (colour: string, size: number) => `fill="none" stroke="${colour}" stroke-width="${n(size)}"`;
  let plan: DesignPlan;
  /** The ground's own shape, where it is laid over the picture: what a tech design's grid and glow keep to. */
  let ground = "";

  if (wordsFirst(design)) {
    // The words stand on the backdrop's own ground, in the middle the backdrop leaves empty. Under them a soft cloud of the ground's colour, strongest in the middle and gone before the edges, keeps them readable whatever was drawn there.
    const [px, py, pw, ph] = [W * 0.1, H * (tall ? 0.24 : 0.2), W * 0.8, H * (tall ? 0.46 : 0.52)];
    const patch = `<defs><radialGradient id="calm"><stop offset="0" stop-color="${c.ground}" stop-opacity="0.96"/><stop offset="0.7" stop-color="${c.ground}" stop-opacity="0.9"/><stop offset="1" stop-color="${c.ground}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${n(W / 2)}" cy="${n(py + ph / 2)}" rx="${n(pw * 0.62)}" ry="${n(ph * 0.66)}" fill="url(#calm)"/>`;
    plan = {
      under: "",
      mask: null,
      window: { left: 0, top: 0, width: W, height: H },
      over: patch,
      words: { left: px, top: py, width: pw, height: ph },
      centred: true,
      sticker: { x: W - e - d / 2, y: py, size: d },
    };
  } else if (acrossPost(design)) {
    // The headline above the subject and the rest under it, with nothing between them and the picture but the ground it melts into.
    // The headline shares the top with the logo, centred between the logo's corner and the same room kept at the other, so the subject under it stays clear.
    const beside = logo ? below - space.top + e * 0.3 : 0;
    const head = { left: e + beside, top: space.top, width: W - (e + beside) * 2, height: H * (side ? 0.34 : 0.3) - space.top };
    const wordsTop = H * (side ? 0.72 : tall ? 0.68 : 0.75);
    const fade = (id: string, from: number, to: number, y: number, h: number, most = 0.94) => `<linearGradient id="${id}" x1="0" x2="0" y1="${String(from)}" y2="${String(to)}"><stop offset="0" stop-color="${c.ground}" stop-opacity="${n(most)}"/><stop offset="0.6" stop-color="${c.ground}" stop-opacity="${n(most * 0.74)}"/><stop offset="1" stop-color="${c.ground}" stop-opacity="0"/></linearGradient><rect x="0" y="${n(y)}" width="${n(W)}" height="${n(h)}" fill="url(#${id})"/>`;
    // On a wide post the picture is the whole of it, under a shade of the ground at the top and the bottom. Else it is a band across the post, between the headline and the words, whose upper and lower edges melt into the ground: however the subject was drawn, it stays clear of both.
    const bandTop = head.top + head.height - s * 0.04;
    const bandHeight = Math.max((W * 9) / 16, wordsTop + s * 0.05 - bandTop);
    const melt = `<defs><linearGradient id="melt" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.1" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.3" stop-color="#fff" stop-opacity="1"/><stop offset="0.74" stop-color="#fff" stop-opacity="1"/><stop offset="0.92" stop-color="#fff" stop-opacity="0.3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect x="0" y="${n(bandTop)}" width="${n(W)}" height="${n(bandHeight)}" fill="url(#melt)"/>`;
    plan = {
      // A podium's ground grows lighter towards the end of the line, with three rings in its top corner.
      under: side ? "" : design === "podium" ? `${full}<defs><linearGradient id="sweep" x1="0" x2="1" y1="1" y2="0"><stop offset="0.35" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0.2"/></linearGradient></defs><rect width="${n(W)}" height="${n(H)}" fill="url(#sweep)"/>${[0, 1, 2].map((index) => `<circle cx="${n(W - e - s * 0.014 - index * s * 0.045)}" cy="${n(space.top + s * 0.02)}" r="${n(s * 0.012)}" fill="none" stroke="${c.line}" stroke-width="${n(s * 0.006)}"/>`).join("")}` : full,
      mask: side ? null : melt,
      window: side ? { left: 0, top: 0, width: W, height: H } : { left: 0, top: bandTop, width: W, height: bandHeight },
      over: `${side ? fade("up", 0, 1, 0, head.top + head.height + s * 0.1, 0.4) + fade("down", 1, 0, wordsTop - s * 0.06, H - (wordsTop - s * 0.06), 0.88) : ""}`,
      words: { left: e, top: wordsTop, width: W - e * 2, height: H - space.bottom - wordsTop },
      head,
      centred: true,
      sticker: { x: W - e - d / 2, y: H * 0.56, size: d },
    };
  } else if (side) {
    const top = below;
    const bottom = H - space.bottom;
    const panel = W * 0.45;
    const sticker = { x: W - e - d / 2, y: e + d / 2, size: d };
    if (design === "slant" || design === "wave") {
      const k = W * 0.04;
      const edge = design === "slant" ? `L${n(panel + k)},0 L${n(panel - k)},${n(H)}` : `L${n(panel)},0 C${n(panel + k * 1.6)},${n(H * 0.3)} ${n(panel - k * 2)},${n(H * 0.62)} ${n(panel)},${n(H)}`;
      const shape = (shift: number, fill: string) => `<path d="M0,0 ${edge} L0,${n(H)} Z" transform="translate(${n(shift)},0)" fill="${fill}"/>`;
      ground = shape(0, "#fff");
      plan = {
        under: "",
        mask: null,
        window: { left: panel - k * 2, top: 0, width: W - (panel - k * 2), height: H },
        over: `${shape(fine ? hair * 3 : thick, c.accent)}${shape(0, c.ground)}${loud ? `<circle cx="0" cy="${n(H)}" r="${n(s * 0.3)}" fill="${c.tone}"/>` : ""}`,
        words: { left: e, top, width: panel - k * 2 - e - s * 0.02, height: bottom - top },
        centred: false,
        sticker,
      };
    } else {
      const left = panel + W * 0.02;
      const box = design === "circle" ? { left: W - e - Math.min(H - e * 2, W * 0.5), top: e, width: Math.min(H - e * 2, W * 0.5), height: Math.min(H - e * 2, W * 0.5) } : { left, top: e, width: W - e - left, height: H - e * 2 };
      const radius = design === "circle" || design === "arch" ? box.width / 2 : s * 0.05;
      const shape = (grow: number, paint: string) =>
        design === "cut"
          ? cut(box, paint)
          : design === "arch"
          ? `<path d="M${n(box.left - grow)},${n(box.top + box.height + grow)} L${n(box.left - grow)},${n(box.top + radius)} A${n(radius + grow)},${n(radius + grow)} 0 0 1 ${n(box.left + box.width + grow)},${n(box.top + radius)} L${n(box.left + box.width + grow)},${n(box.top + box.height + grow)} Z" ${paint}/>`
          : `<rect x="${n(box.left - grow)}" y="${n(box.top - grow)}" width="${n(box.width + grow * 2)}" height="${n(box.height + grow * 2)}" rx="${n(radius + grow)}" ${paint}/>`;
      plan = {
        under: `${full}${loud ? `<circle cx="${n(panel * 0.1)}" cy="${n(H)}" r="${n(s * 0.34)}" fill="${c.tone}"/>${dots(panel - s * 0.16, H - e - s * 0.1, 4, 3, s * 0.035, c.accent)}` : ""}${elite && design !== "cut" ? shape(s * 0.02, `fill="${c.tone}"`) : ""}${design === "cut" ? brackets(box) : fine ? shape(elite ? s * 0.04 : s * 0.02, outline) : design === "frame" ? `<g transform="translate(${n(s * 0.022)},${n(s * 0.022)})">${shape(0, `fill="${c.accent}"`)}</g>` : shape(s * 0.022, outline)}`,
        mask: shape(0, 'fill="#fff"'),
        window: box,
        over: "",
        words: { left: e, top, width: box.left - e - s * 0.07, height: bottom - top },
        centred: false,
        sticker: { x: box.left + d * 0.2, y: box.top + box.height - d * 0.45, size: d },
      };
    }
  } else if (design === "slant" || design === "wave") {
    const y0 = H * (tall ? 0.46 : 0.5);
    const dz = H * (design === "slant" ? 0.05 : 0.03);
    const slant = design === "slant";
    const edge = slant ? `M0,${n(y0 + dz)} L${n(W)},${n(y0 - dz)}` : `M0,${n(y0 + dz)} C${n(W * 0.3)},${n(y0 - dz * 3.2)} ${n(W * 0.6)},${n(y0 + dz * 3.4)} ${n(W)},${n(y0 - dz)}`;
    const shape = (shift: number, fill: string) => `<path d="${edge} L${n(W)},${n(H)} L0,${n(H)} Z" transform="translate(0,${n(-shift)})" fill="${fill}"/>`;
    const lowest = y0 + dz * (slant ? 1 : 1.5);
    ground = shape(0, "#fff");
    plan = {
      under: "",
      mask: null,
      window: { left: 0, top: 0, width: W, height: lowest + 2 },
      over: `${fine ? `<path d="${edge}" transform="translate(0,${n(-s * 0.018)})" ${stroke(c.accent, tech ? s * 0.006 : hair * 1.5)}/>` : shape(thick, c.accent)}${shape(0, c.ground)}${loud ? `<circle cx="${n(W * 0.96)}" cy="${n(H)}" r="${n(s * 0.2)}" fill="${c.tone}"/>` : ""}`,
      words: { left: e, top: lowest + s * 0.04, width: W - e * 2, height: H - space.bottom - (lowest + s * 0.04) },
      centred: o.centred,
      sticker: { x: W - e - d / 2, y: y0 - dz - d * 0.45, size: d },
    };
  } else {
    const top = head;
    const y1 = H * (tall ? 0.5 : 0.55);
    if (design === "arch") {
      const aw = W * (tall ? 0.74 : 0.6);
      const ax = (W - aw) / 2;
      const r = Math.min(aw / 2, y1 - top);
      const shape = (grow: number, paint: string, open = false) => `<path d="M${n(ax - grow)},${n(y1)} L${n(ax - grow)},${n(top + r)} A${n(r + grow)},${n(r + grow)} 0 0 1 ${n(ax + aw + grow)},${n(top + r)} L${n(ax + aw + grow)},${n(y1)}${open ? "" : " Z"}" ${paint}/>`;
      plan = {
        under: `${full}${loud ? `<circle cx="${n(W * 0.08)}" cy="${n(y1)}" r="${n(s * 0.2)}" fill="${c.tone}"/><circle cx="${n(W * 0.95)}" cy="${n(top + s * 0.1)}" r="${n(s * 0.12)}" fill="${c.tone}"/>${dots(ax + aw + s * 0.04, top + s * 0.2, 3, 5, s * 0.035, c.accent)}` : ""}${elite ? shape(s * 0.022, `fill="${c.tone}"`) : ""}${shape(elite ? s * 0.045 : s * 0.022, outline, true)}`,
        mask: shape(0, 'fill="#fff"'),
        window: { left: ax, top, width: aw, height: y1 - top },
        over: "",
        words: { left: e, top: y1 + s * 0.045, width: W - e * 2, height: H - space.bottom - (y1 + s * 0.045) },
        centred: true,
        sticker: { x: ax + aw - d * 0.05, y: y1 - d * 0.45, size: d },
      };
    } else if (design === "circle") {
      const D = s * (o.centred ? 0.48 : 0.52);
      const cx = o.centred ? W / 2 : W - D * 0.42;
      const cy = top + D / 2;
      const circle = (r: number, paint: string, shift = 0) => `<circle cx="${n(cx + shift)}" cy="${n(cy + shift)}" r="${n(r)}" ${paint}/>`;
      const left = Math.max(0, cx - D / 2);
      plan = {
        under: `${full}${fine ? "" : circle(D * 0.6, `fill="${c.tone}"`, s * 0.03)}${loud ? dots(e, cy + s * 0.02, 5, 4, s * 0.035, c.accent) : ""}${elite ? circle(D / 2 + s * 0.022, `fill="${c.tone}"`) : ""}${circle(D / 2 + (elite ? s * 0.045 : s * 0.024), outline)}`,
        mask: circle(D / 2, 'fill="#fff"'),
        window: { left, top: cy - D / 2, width: Math.min(W, cx + D / 2) - left, height: D },
        over: "",
        words: { left: e, top: cy + D / 2 + s * 0.05, width: W - e * 2, height: H - space.bottom - (cy + D / 2 + s * 0.05) },
        centred: o.centred,
        sticker: { x: o.centred ? cx + D * 0.42 : cx - D * 0.4, y: cy + D * 0.36, size: d },
      };
    } else {
      const box = { left: e, top, width: W - e * 2, height: y1 - top };
      const rect = (grow: number, paint: string) => design === "cut" ? cut(box, paint) : `<rect x="${n(box.left - grow)}" y="${n(box.top - grow)}" width="${n(box.width + grow * 2)}" height="${n(box.height + grow * 2)}" rx="${n(s * 0.045 + grow)}" ${paint}/>`;
      plan = {
        under: `${full}${elite && design !== "cut" ? rect(s * 0.02, `fill="${c.tone}"`) : ""}${design === "cut" ? brackets(box) : fine ? rect(elite ? s * 0.04 : s * 0.018, outline) : `<g transform="translate(${n(s * 0.022)},${n(s * 0.022)})">${rect(0, `fill="${c.accent}"`)}</g>`}`,
        mask: rect(0, 'fill="#fff"'),
        window: box,
        over: "",
        words: { left: e, top: y1 + s * 0.065, width: W - e * 2, height: H - space.bottom - (y1 + s * 0.065) },
        centred: o.centred,
        sticker: { x: W - e - d * 0.4, y: y1 - d * 0.3, size: d },
      };
    }
  }

  // A stage keeps its picture whole: nothing is laid over it but its own fades and shapes.
  if (tech && !acrossPost(design) && !wordsFirst(design)) {
    // A faint grid and a glow behind the words, and three dots at their far corner.
    const w = plan.words;
    const step = s * 0.05;
    const lines = [...Array.from({ length: Math.ceil(W / step) }, (_, index) => `M${n(index * step)},0 V${n(H)}`), ...Array.from({ length: Math.ceil(H / step) }, (_, index) => `M0,${n(index * step)} H${n(W)}`)].join(" ");
    const clipped = ground === "" ? "" : `<clipPath id="room">${ground}</clipPath>`;
    const extra = `<defs><radialGradient id="glow"><stop offset="0" stop-color="${c.glow}" stop-opacity="0.75"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>${clipped}</defs><g${clipped ? ' clip-path="url(#room)"' : ""}><circle cx="${n(side ? 0 : W)}" cy="${n(H)}" r="${n(s * 0.75)}" fill="url(#glow)"/><path d="${lines}" fill="none" stroke="${c.line}" stroke-opacity="0.13" stroke-width="${n(hair * 0.7)}"/>${[0, 1, 2].map((index) => `<circle cx="${n(w.left + w.width - s * 0.012 - index * s * 0.028)}" cy="${n(w.top + s * 0.012)}" r="${n(s * 0.008)}" fill="${c.accent}"/>`).join("")}</g>`;
    if (plan.under === "") plan.over += extra;
    else plan.under = plan.under.replace(full, `${full}${extra}`);
  }

  if ((!tech || acrossPost(design)) && !wordsFirst(design)) {
    // A fine grain on the ground alone, as printed paper has: light and dark specks too faint to change a colour or touch the picture or the words. A tech layout stays clean, except a stage: there the grain lies under the subject only, where the ground is, and fades to nothing before it reaches the subject; the top of the picture is left as it was made.
    const speck = (id: string, seed: number, tint: number, strength: number) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${n(820 / s)}" numOctaves="2" seed="${String(seed)}"/><feColorMatrix values="0 0 0 0 ${String(tint)} 0 0 0 0 ${String(tint)} 0 0 0 0 ${String(tint)} ${n(strength)} 0 0 0 ${n(-strength * 0.42)}"/></filter>`;
    // Only a wide stage has no ground of its own: there the grain keeps to the lower part of the picture.
    const staged = acrossPost(design) && plan.under === "";
    const room = staged ? `<linearGradient id="clear" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="0.66" stop-color="#000"/><stop offset="0.8" stop-color="#fff"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="paper" maskUnits="userSpaceOnUse" x="0" y="0" width="${n(W)}" height="${n(H)}"><rect width="${n(W)}" height="${n(H)}" fill="url(#clear)"/></mask>` : ground === "" ? "" : `<clipPath id="paper">${ground}</clipPath>`;
    const sheet = (id: string) => `<rect x="0" y="0" width="${n(W)}" height="${n(H)}" filter="url(#${id})"/>`;
    const grain = `<defs>${speck("light", 7, 1, staged ? 0.7 : 0.5)}${speck("dark", 19, 0, staged ? 0.8 : 0.6)}${room}</defs><g${staged ? ' mask="url(#paper)"' : room ? ' clip-path="url(#paper)"' : ""}>${sheet("light")}${sheet("dark")}</g>`;
    if (plan.under === "") plan.over += grain;
    else plan.under = plan.under.replace(full, `${full}${grain}`);
  }

  if (elite && !wordsFirst(design)) {
    // A soft light on the ground behind the window, and a fine border inside the edge with a ring at each corner.
    const [cx, cy] = [plan.window.left + plan.window.width / 2, plan.window.top + plan.window.height / 2];
    const m = e * 0.42;
    const ring = (x: number, y: number) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(s * 0.009)}" fill="${c.ground}" stroke="${c.accent}" stroke-width="${n(hair)}"/>`;
    const border = `<rect x="${n(m)}" y="${n(m)}" width="${n(W - m * 2)}" height="${n(H - m * 2)}" fill="none" stroke="${c.line}" stroke-opacity="0.6" stroke-width="${n(hair * 0.8)}"/>${ring(m, m)}${ring(W - m, m)}${ring(m, H - m)}${ring(W - m, H - m)}`;
    if (plan.under === "") plan.over += border;
    else plan.under = plan.under.replace(full, `${full}<defs><radialGradient id="lift"><stop offset="0" stop-color="${c.glow}" stop-opacity="0.55"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient></defs><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(s * 0.75)}" fill="url(#lift)"/>${border}`);
  }

  const flip = (svg: string): string => (o.rtl && svg !== "" ? `<g transform="matrix(-1 0 0 1 ${n(W)} 0)">${svg}</g>` : svg);
  const placed = (box: Box): Box => whole(o.rtl ? mirrored(box, W) : box);
  return {
    under: flip(plan.under),
    mask: plan.mask === null ? null : flip(plan.mask),
    window: placed(plan.window),
    over: flip(plan.over),
    words: placed(plan.words),
    ...(plan.head ? { head: placed(plan.head) } : {}),
    centred: plan.centred,
    sticker: { x: Math.round(o.rtl ? W - plan.sticker.x : plan.sticker.x), y: Math.round(plan.sticker.y), size: Math.round(plan.sticker.size) },
  };
}
