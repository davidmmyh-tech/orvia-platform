/**
 * What a picture or a 3D model may cost (docs/features/ai-media.md, Cost): pure, so each rule is
 * tested alone. Money is in millionths of a US dollar, always whole numbers.
 */
import type { MediaModelFacts, MediaPrice } from "@/infra/providers/media/media.port";

/** What is asked of the model, as far as its price goes. */
export interface MediaAsk {
  /** The size of the picture, in millions of pixels. Null for a 3D model. */
  megapixels: number | null;
  /** How many pictures are sent with it. */
  inputs: number;
  /** Null: not said, so the model's dearest quality is assumed. */
  quality: string | null;
}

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
  const extras = prices.filter((price) => price.unit === "output" && price.extra).reduce((sum, price) => sum + price.microUsd, 0);
  const sent = prices.filter((price) => price.unit === "input").reduce((sum, price) => sum + price.microUsd * Math.max(0, ask.inputs - (price.after ?? 0)), 0);
  return Math.max(1, Math.ceil(base + area + extras + sent));
}

export interface MediaAskProblem {
  field: "width" | "height" | "quality" | "inputs" | "prompt";
  rule: string;
}

/** Why the model cannot take the request, or null. Checked before anything is held. */
export function mediaAskProblem(facts: Pick<MediaModelFacts, "kind" | "qualities" | "size" | "maxInputs" | "takesPrompt">, ask: { width?: number; height?: number; quality?: string; inputs: number; prompt: boolean }): MediaAskProblem | null {
  if (ask.inputs > facts.maxInputs) return { field: "inputs", rule: facts.maxInputs === 0 ? "not_taken" : "too_many" };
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
 * The space a file is expected to take, checked before the model runs so a full account is refused
 * before it pays: two bytes a pixel for a picture (with its thumbnail), 30 MB for a 3D model. The
 * real size is what is counted once the file is stored.
 */
export const expectedBytes = (megapixels: number | null): number => (megapixels === null ? 30 * 1024 * 1024 : Math.ceil(megapixels * 2_000_000) + 100_000);
