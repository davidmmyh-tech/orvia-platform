/**
 * Pictures a text model reads (docs/features/ai-and-chat.md, Pictures): pure, so each rule is
 * tested alone. A picture is brought down to a size every model reads in full, so what it costs can
 * be held for before it is sent.
 */

/**
 * The longest side of a picture as it is sent, in pixels; larger ones are brought down to it. A
 * picture is billed by its pixels, so the size is what it costs. `standard` is enough to see what a
 * photo shows and is under half the tokens of `high`; `high` is for a picture whose small text or
 * fine detail must be read, and is the most a model reads in full.
 */
export const AI_IMAGE_SIDES = { standard: 1_024, high: 1_568 } as const;
export type AiImageDetail = keyof typeof AI_IMAGE_SIDES;
/** What an action gets when it does not ask: the cheaper one. */
export const DEFAULT_AI_IMAGE_DETAIL: AiImageDetail = "standard";
/** The most pictures one action sends. */
export const AI_IMAGE_MAX_COUNT = 4;
/** Pixels one input token covers, on the low side, so the estimate is on the high side. */
const PIXELS_PER_TOKEN = 750;

/** A picture's size as it is sent: the longest side brought down to the detail's side, never up. */
export function aiImageSize(width: number, height: number, detail: AiImageDetail = DEFAULT_AI_IMAGE_DETAIL): { width: number; height: number } {
  const scale = Math.min(1, AI_IMAGE_SIDES[detail] / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The input tokens a picture of this size may count as, estimated on the high side, for the hold. */
export const estimateImageTokens = (width: number, height: number): number => Math.ceil((width * height) / PIXELS_PER_TOKEN);
