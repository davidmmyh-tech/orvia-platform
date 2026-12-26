/**
 * What an AI action costs (docs/features/ai-and-chat.md, Cost): pure, so each rule is tested alone.
 * Money is in millionths of a US dollar (micro-USD), always whole numbers. Rates are micro-USD per
 * million tokens.
 */
import type { TextTurn, TextUsage } from "@/infra/providers/ai/text-model.port";

/** A model's published prices, as the hold and the estimates use them. */
export interface AiRateSet {
  input: number;
  output: number;
  /** Input read from the provider's cache. Null: charged as plain input. */
  cachedInput: number | null;
  /** Input written into the provider's cache. Null: charged as plain input. */
  cacheWrite: number | null;
}

/** What pricing an action needs: the model's rates, and the cost one credit covers. */
export interface AiPrices {
  rates: AiRateSet;
  creditMicroUsd: number;
}

export function ratesFrom(row: { inputMicroUsdPerMTok: number; outputMicroUsdPerMTok: number; cachedInputMicroUsdPerMTok: number | null; cacheWriteMicroUsdPerMTok: number | null }): AiRateSet {
  return { input: row.inputMicroUsdPerMTok, output: row.outputMicroUsdPerMTok, cachedInput: row.cachedInputMicroUsdPerMTok, cacheWrite: row.cacheWriteMicroUsdPerMTok };
}

const PER = 1_000_000;

/**
 * What the input may cost a token, at most: a first call writes the system turn into the cache,
 * and a cache write costs more than plain input.
 */
export const holdInputRate = (rates: AiRateSet): number => Math.max(rates.input, rates.cacheWrite ?? 0);

/**
 * The provider's own cost when it reports one. Otherwise its token counts at the rates, rounded up:
 * cached and cache-written input at their own rates, the rest of the input at the input rate.
 */
export function costOf(usage: TextUsage, rates: AiRateSet): number {
  if (usage.costMicroUsd !== null) return usage.costMicroUsd;
  const cached = Math.min(usage.cachedTokens, usage.inputTokens);
  const written = Math.min(usage.cacheWriteTokens, usage.inputTokens - cached);
  const plain = usage.inputTokens - cached - written;
  return Math.ceil((plain * rates.input + cached * (rates.cachedInput ?? rates.input) + written * (rates.cacheWrite ?? rates.input) + usage.outputTokens * rates.output) / PER);
}

/** Credits for a cost: rounded up, and never less than 1 for an action that ran. */
export const creditsFor = (costMicroUsd: number, creditMicroUsd: number): number => Math.max(1, Math.ceil(costMicroUsd / creditMicroUsd));

/** Characters a token holds, at the least: of plain English, digits, JSON and marks; and of anything else (Arabic). */
const PLAIN_CHARS_PER_TOKEN = 3;
const OTHER_CHARS_PER_TOKEN = 1.3;

/**
 * Tokens in a text, estimated on the high side, for holds and for a reply stopped before the
 * provider counted it. Measured on 115 real calls to two models (2026-12-26): none took more than
 * 0.95 of this. Two characters a token for everything, as it was, held nearly twice what English
 * instructions cost (so a small balance was refused a reply it could pay) and less than Arabic did.
 */
export function estimateTokens(text: string): number {
  const other = (text.match(/[\u0080-\uffff]/g) ?? []).length;
  return Math.ceil((text.length - other) / PLAIN_CHARS_PER_TOKEN + other / OTHER_CHARS_PER_TOKEN);
}

/** The input of an action, estimated: its turns, and the tokens of the pictures sent with them (`imageTokens`, from ai-image-rules). */
export const estimateInput = (turns: TextTurn[], imageTokens = 0): number => turns.reduce((sum, turn) => sum + estimateTokens(turn.content), 0) + imageTokens;

/** The most an action may cost: its input as estimated, at the highest input rate, and every token it may write. */
export function holdCostOf(turns: TextTurn[], maxOutputTokens: number, rates: AiRateSet, imageTokens = 0): number {
  return Math.ceil((estimateInput(turns, imageTokens) * holdInputRate(rates) + maxOutputTokens * rates.output) / PER);
}

/**
 * A reply stopped before the provider said what it cost: the input as the hold estimated it, and
 * the text written, its tokens estimated, all on the high side.
 */
export function stoppedCostOf(turns: TextTurn[], written: string, rates: AiRateSet, imageTokens = 0): { costMicroUsd: number; inputTokens: number; outputTokens: number } {
  const inputTokens = estimateInput(turns, imageTokens);
  const outputTokens = estimateTokens(written);
  return { costMicroUsd: Math.ceil((inputTokens * holdInputRate(rates) + outputTokens * rates.output) / PER), inputTokens, outputTokens };
}

/**
 * The turns sent with a new message: the system turn, then the newest messages that fit in
 * `maxInputTokens`; older ones drop off. The newest message is always kept.
 */
export function fitContext(system: TextTurn, history: TextTurn[], maxInputTokens: number): TextTurn[] {
  let budget = maxInputTokens - estimateTokens(system.content);
  const kept: TextTurn[] = [];
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const turn = history[i]!;
    const cost = estimateTokens(turn.content);
    if (kept.length > 0 && cost > budget) break;
    kept.unshift(turn);
    budget -= cost;
  }
  return [system, ...kept];
}

/** The provider's bill and ours differ by more than this: 2% of the larger, and never less than a cent. */
export function spendGap(oursMicroUsd: number, theirsMicroUsd: number): { gapMicroUsd: number; over: boolean } {
  const gapMicroUsd = Math.abs(oursMicroUsd - theirsMicroUsd);
  return { gapMicroUsd, over: gapMicroUsd > Math.max(10_000, Math.ceil(Math.max(oursMicroUsd, theirsMicroUsd) * 0.02)) };
}
