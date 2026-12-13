/**
 * What an AI action costs (docs/features/ai-and-chat.md, Cost): pure, so each rule is tested alone.
 * Money is in millionths of a US dollar (micro-USD), always whole numbers.
 */
import type { TextTurn, TextUsage } from "../../../../infra/providers/ai/text-model.port";

/** The AI settings, once staff have set all three. */
export interface AiPrices {
  inputMicroUsdPerMTok: number;
  outputMicroUsdPerMTok: number;
  /** The cost one credit covers. */
  creditMicroUsd: number;
}

/** Null until every price is set: AI actions are refused until then (`ai_unavailable`). */
export function pricesFrom(row: { inputMicroUsdPerMTok: number | null; outputMicroUsdPerMTok: number | null; creditMicroUsd: number | null } | null): AiPrices | null {
  if (!row || row.inputMicroUsdPerMTok === null || row.outputMicroUsdPerMTok === null || !row.creditMicroUsd) return null;
  return { inputMicroUsdPerMTok: row.inputMicroUsdPerMTok, outputMicroUsdPerMTok: row.outputMicroUsdPerMTok, creditMicroUsd: row.creditMicroUsd };
}

/** The provider's own cost when it reports one; else the tokens at the settings' prices, rounded up. */
export function costOf(usage: TextUsage, prices: AiPrices): number {
  if (usage.costMicroUsd !== null) return usage.costMicroUsd;
  return Math.ceil((usage.inputTokens * prices.inputMicroUsdPerMTok + usage.outputTokens * prices.outputMicroUsdPerMTok) / 1_000_000);
}

/** Credits for a cost: rounded up, and never less than 1 for an action that ran. */
export const creditsFor = (costMicroUsd: number, prices: AiPrices): number => Math.max(1, Math.ceil(costMicroUsd / prices.creditMicroUsd));

/**
 * Tokens in a text, estimated on the high side (two characters a token; Arabic takes more tokens
 * than English), for holds and for a reply stopped before the provider counted it.
 */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 2);

/** The most an action may cost: its input as estimated, and every token it may write. */
export function maxCostOf(turns: TextTurn[], maxOutputTokens: number, prices: AiPrices): number {
  const inputTokens = turns.reduce((sum, turn) => sum + estimateTokens(turn.content), 0);
  return costOf({ inputTokens, outputTokens: maxOutputTokens, costMicroUsd: null }, prices);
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
