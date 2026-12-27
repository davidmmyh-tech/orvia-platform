/**
 * What a picture, a 3D model, a video's clip or its sound may cost (docs/features/ai-media.md, Cost; videos.md): pure, so each rule is
 * tested alone. Money is in millionths of a US dollar, always whole numbers.
 */
import type { MediaModelFacts, MediaPrice } from "@/infra/providers/media/media.port";

/** What is asked of the model, as far as its price goes. */
export interface MediaAsk {
  /** The size of the picture, in millions of pixels. Null for a 3D model and a clip. */
  megapixels: number | null;
  /** How many pictures are sent with it. */
  inputs: number;
  /** A picture's quality, or a clip's resolution. Null: not said, so the model's dearest is assumed. */
  quality: string | null;
  /** How long the clip, or the piece of music, is, in seconds. Null for anything else. */
  seconds: number | null;
  /** A voice: the text it speaks. Absent for anything else. */
  text?: string;
}

/** What a piece of music of this length may cost: `mediaHoldOf` with nothing but its seconds. */
export const musicHoldOf = (prices: MediaPrice[], seconds: number): number => mediaHoldOf(prices, { megapixels: null, inputs: 0, quality: null, seconds });
/** What speaking this text may cost: `mediaHoldOf` with nothing but its text. */
export const speechHoldOf = (prices: MediaPrice[], text: string): number => mediaHoldOf(prices, { megapixels: null, inputs: 0, quality: null, seconds: null, text });

/** The most writing a recording down may cost: every second it may last (its real length is the provider's to say). */
export const transcriptHoldOf = musicHoldOf;

export const megapixelsOf = (width: number, height: number): number => (width * height) / 1_000_000;

/** A price counts for a request unless something it says rules the request out. */
function reaches(price: MediaPrice, ask: MediaAsk): boolean {
  if (price.mode !== null && price.mode !== (ask.inputs > 0 ? "image" : "text")) return false;
  if (price.quality !== null && ask.quality !== null && price.quality !== ask.quality) return false;
  if (ask.megapixels !== null && price.maxMegapixels !== null && ask.megapixels > price.maxMegapixels) return false;
  if (ask.megapixels !== null && price.aboveMegapixels !== null && ask.megapixels <= price.aboveMegapixels) return false;
  return true;
}

const highest = (prices: MediaPrice[]): number => prices.reduce((most, price) => Math.max(most, price.microUsd), 0);

/**
 * What measured runs say a file of this size costs: the dearest run no larger than the first
 * measured size that covers it. Larger than every measured size: the dearest run, scaled up by the
 * pixels. Runs with no size (3D models): the dearest.
 */
function measuredHold(runs: MediaPrice[], megapixels: number | null): number {
  const sized = runs.filter((run) => run.megapixels !== null);
  if (megapixels === null || !sized.length) return highest(runs);
  const covering = sized.map((run) => run.megapixels!).filter((size) => size >= megapixels);
  if (covering.length) {
    const bound = Math.min(...covering);
    return highest(sized.filter((run) => run.megapixels! <= bound));
  }
  const largest = Math.max(...sized.map((run) => run.megapixels!));
  return Math.ceil((highest(sized) * megapixels) / largest);
}

/**
 * The most one file may cost, which is what is held: the dearest price for the file that the
 * request can reach, every megapixel of it at the dearest megapixel price, every extra the model
 * lists (which ones a request uses is not known here), and each picture sent that is charged for.
 * A clip: every second of it at the dearest price a second that its resolution can reach.
 * A voice: every character of its text at the dearest price a character, and every UTF-8 byte of
 * it at the dearest price a byte.
 * Never less than one micro-dollar.
 */
export function mediaHoldOf(prices: MediaPrice[], ask: MediaAsk): number {
  const file = prices.filter((price) => price.unit === "output" && !price.extra);
  const listed = file.filter((price) => !price.measured);
  const reached = listed.filter((price) => reaches(price, ask));
  // Nothing listed fits (a size outside every tier): the dearest listed price, so the hold is not short.
  const base = listed.length ? highest(reached.length ? reached : listed) : measuredHold(file, ask.megapixels);

  const perMegapixel = prices.filter((price) => price.unit === "megapixel");
  const area = ask.megapixels === null ? 0 : highest(perMegapixel) * Math.ceil(ask.megapixels);
  const perSecond = prices.filter((price) => price.unit === "second");
  const everySecond = perSecond.filter((price) => !price.extra);
  const reachedSecond = everySecond.filter((price) => reaches(price, ask));
  const seconds = ask.seconds === null ? 0 : Math.ceil(ask.seconds);
  // No price fits the resolution asked: the dearest a second, so the hold is not short.
  const time = seconds * (highest(reachedSecond.length ? reachedSecond : everySecond) + perSecond.filter((price) => price.extra).reduce((sum, price) => sum + price.microUsd, 0));
  const extras = prices.filter((price) => price.unit === "output" && price.extra).reduce((sum, price) => sum + price.microUsd, 0);
  const sent = prices.filter((price) => price.unit === "input").reduce((sum, price) => sum + price.microUsd * Math.max(0, ask.inputs - (price.after ?? 0)), 0);
  const spoken = ask.text === undefined ? 0 : highest(prices.filter((price) => price.unit === "character")) * ask.text.length + highest(prices.filter((price) => price.unit === "byte")) * Buffer.byteLength(ask.text, "utf8");
  return Math.max(1, Math.ceil(base + area + time + extras + sent + spoken));
}

/**
 * The quality each use of a picture is worth (docs/features/ai-media.md, Cost): the first of these
 * the model has. The one place to change what a kind of picture is made at.
 */
const PICTURE_QUALITY = {
  /** A campaign's picture, on a post. */
  post: ["medium"],
  /** A product shot: what a shopper judges the product by, looked at closely. */
  product: ["medium"],
  /** The product alone, which shots or a 3D model are then made from: what is lost here is lost in all of them. */
  product_reference: ["medium"],
  /** A picture on a store's page, shown up to the whole width of a screen. */
  store: ["medium"],
  /** The business's logo drawn again: clean edges, used everywhere. */
  logo: ["medium"],
  /** One frame of a clip, which is of a lower resolution and moves: never looked at by itself. */
  video_still: ["low", "medium"],
} as const satisfies Record<string, readonly string[]>;
export type PictureUse = keyof typeof PICTURE_QUALITY;

/** The quality a picture is asked at, among the model's own, so its price is known before it is made. Undefined: the model has none its use names, and decides itself. */
export const pictureQuality = (qualities: readonly string[], use: PictureUse): string | undefined => PICTURE_QUALITY[use].find((quality) => qualities.includes(quality));

export interface MediaAskProblem {
  field: "width" | "height" | "quality" | "inputs" | "prompt" | "seconds" | "resolution";
  rule: string;
}

/** Why the model cannot take the request, or null. Checked before anything is held. */
export function mediaAskProblem(
  facts: Pick<MediaModelFacts, "kind" | "qualities" | "size" | "seconds" | "maxInputs" | "takesPrompt">,
  ask: { width?: number; height?: number; quality?: string; inputs: number; prompt: boolean; /** A clip: how long. */ seconds?: number; /** A clip: one of the model's resolutions. */ resolution?: string },
): MediaAskProblem | null {
  if (ask.inputs > facts.maxInputs) return { field: "inputs", rule: facts.maxInputs === 0 ? "not_taken" : "too_many" };
  if (facts.kind === "video") {
    // A clip is one picture set moving: exactly one, with the words for what moves.
    if (ask.inputs !== 1) return { field: "inputs", rule: ask.inputs === 0 ? "isNotEmpty" : "too_many" };
    if (!ask.prompt) return { field: "prompt", rule: "isNotEmpty" };
    if (ask.seconds === undefined || !Number.isInteger(ask.seconds) || ask.seconds < 1) return { field: "seconds", rule: "isInt" };
    if (facts.seconds && (ask.seconds < facts.seconds.min || ask.seconds > facts.seconds.max)) return { field: "seconds", rule: ask.seconds < facts.seconds.min ? "min" : "max" };
    if (ask.resolution !== undefined && !facts.qualities.includes(ask.resolution)) return { field: "resolution", rule: "isIn" };
    return null;
  }
  if (facts.kind === "model3d") return ask.inputs === 0 && !(ask.prompt && facts.takesPrompt) ? { field: facts.takesPrompt ? "prompt" : "inputs", rule: "isNotEmpty" } : null;
  if (!ask.prompt) return { field: "prompt", rule: "isNotEmpty" };
  if (ask.quality !== undefined && !facts.qualities.includes(ask.quality)) return { field: "quality", rule: "isIn" };
  for (const field of ["width", "height"] as const) {
    const side = ask[field];
    if (side === undefined || !Number.isInteger(side) || side < 1) return { field, rule: "isInt" };
    if (facts.size && (side < facts.size.min || side > facts.size.max)) return { field, rule: side < facts.size.min ? "min" : "max" };
    if (facts.size && side % facts.size.step !== 0) return { field, rule: "step" };
  }
  return null;
}


/**
 * The resolution a clip of this size is asked at, among the model's own (`480p`, `720p`: the number
 * is the short side): the smallest that is not below the clip's short side, else the largest it
 * has. Undefined: the model names none, and decides itself.
 */
export function videoResolutionFor(qualities: readonly string[], width: number, height: number): string | undefined {
  const sized = qualities.map((name) => ({ name, side: Number(/(\d+)/.exec(name)?.[1] ?? Number.NaN) })).filter((item) => Number.isFinite(item.side));
  if (!sized.length) return qualities[0];
  const short = Math.min(width, height);
  const enough = sized.filter((item) => item.side >= short).sort((a, b) => a.side - b.side);
  return (enough[0] ?? sized.sort((a, b) => b.side - a.side)[0]!).name;
}
