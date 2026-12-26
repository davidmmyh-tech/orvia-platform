import { costOf, creditsFor, estimateTokens, fitContext, holdCostOf, holdInputRate, ratesFrom, spendGap, stoppedCostOf } from "./ai-cost-rules";

// Claude Haiku 4.5 at Runware: $1 in, $5 out, $0.10 cached, $1.25 cache write, per million tokens.
const HAIKU = { input: 1_000_000, output: 5_000_000, cachedInput: 100_000, cacheWrite: 1_250_000 };
// A model with no cache prices: $0.50 in, $1.50 out.
const PLAIN = { input: 500_000, output: 1_500_000, cachedInput: null, cacheWrite: null };
const usage = (over: Partial<Parameters<typeof costOf>[0]> = {}) => ({ inputTokens: 1_000, outputTokens: 1_000, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: null, ...over });

describe("AI cost rules", () => {
  it("reads a model's rates from its row", () => {
    expect(ratesFrom({ inputMicroUsdPerMTok: 1_000_000, outputMicroUsdPerMTok: 5_000_000, cachedInputMicroUsdPerMTok: 100_000, cacheWriteMicroUsdPerMTok: 1_250_000 })).toEqual(HAIKU);
  });

  it("prices tokens, rounded up; a provider's own cost wins", () => {
    expect(costOf(usage(), PLAIN)).toBe(2_000);
    expect(costOf(usage({ inputTokens: 1, outputTokens: 0 }), PLAIN)).toBe(1);
    expect(costOf(usage({ costMicroUsd: 7_777 }), PLAIN)).toBe(7_777);
    expect(costOf(usage({ costMicroUsd: 0 }), PLAIN)).toBe(0);
  });

  it("prices cached and cache-written input at their own rates, and as plain input when the model has none", () => {
    // 600 read from cache ($0.00006), 100 written ($0.000125), 300 plain ($0.0003), 100 out ($0.0005).
    const mixed = usage({ inputTokens: 1_000, cachedTokens: 600, cacheWriteTokens: 100, outputTokens: 100 });
    expect(costOf(mixed, HAIKU)).toBe(60 + 125 + 300 + 500);
    expect(costOf(mixed, PLAIN)).toBe(500 + 150);
    // Counts that do not add up never price more input than there was.
    expect(costOf(usage({ inputTokens: 100, cachedTokens: 500, cacheWriteTokens: 500, outputTokens: 0 }), HAIKU)).toBe(10);
  });

  it("turns cost into credits, rounded up, at least 1", () => {
    expect(creditsFor(2_000, 1_000)).toBe(2);
    expect(creditsFor(2_001, 1_000)).toBe(3);
    expect(creditsFor(0, 1_000)).toBe(1);
  });

  it("holds the most an action may cost: its input estimated high at the cache-write rate, and every token it may write", () => {
    expect(estimateTokens("abcd")).toBe(2);
    // Arabic takes more tokens than the same length of English.
    expect([estimateTokens("x".repeat(600)), estimateTokens("ش".repeat(600))]).toEqual([200, 462]);
    expect(holdInputRate(HAIKU)).toBe(1_250_000);
    expect(holdInputRate(PLAIN)).toBe(500_000);
    const turns = [{ role: "user" as const, content: "x".repeat(3_000) }];
    // 1,000 tokens in at $1.25 ($0.00125) and 1,000 out at $5 ($0.005).
    expect(holdCostOf(turns, 1_000, HAIKU)).toBe(6_250);
    expect(holdCostOf(turns, 1_000, PLAIN)).toBe(2_000);
  });

  it("holds for the pictures sent with the turns, as input", () => {
    const turns = [{ role: "user" as const, content: "x".repeat(3_000) }];
    // 1,000 more tokens in at $1.25.
    expect(holdCostOf(turns, 1_000, HAIKU, 1_000)).toBe(6_250 + 1_250);
    expect(stoppedCostOf(turns, "", HAIKU, 1_000)).toEqual({ costMicroUsd: 2_500, inputTokens: 2_000, outputTokens: 0 });
  });

  it("a hold covers the real cost of the same call, whatever came from the cache", () => {
    const turns = [{ role: "system" as const, content: "s".repeat(1_800) }, { role: "user" as const, content: "u".repeat(1_200) }];
    const hold = holdCostOf(turns, 500, HAIKU);
    for (const real of [usage({ inputTokens: 1_000, cacheWriteTokens: 600, outputTokens: 500 }), usage({ inputTokens: 1_000, cachedTokens: 600, outputTokens: 500 }), usage({ inputTokens: 1_000, outputTokens: 500 })]) {
      expect(costOf(real, HAIKU)).toBeLessThanOrEqual(hold);
    }
  });

  it("estimates a stopped reply on the high side: the input as held, and the text written", () => {
    const turns = [{ role: "user" as const, content: "x".repeat(3_000) }];
    expect(stoppedCostOf(turns, "y".repeat(300), HAIKU)).toEqual({ costMicroUsd: 1_250 + 500, inputTokens: 1_000, outputTokens: 100 });
    expect(stoppedCostOf(turns, "y".repeat(300), HAIKU).costMicroUsd).toBeLessThanOrEqual(holdCostOf(turns, 100, HAIKU));
  });

  it("sends the newest messages that fit, always the last one, after the system turn", () => {
    const system = { role: "system" as const, content: "sys" };
    const history = [
      { role: "user" as const, content: "a".repeat(100) },
      { role: "assistant" as const, content: "b".repeat(100) },
      { role: "user" as const, content: "c".repeat(100) },
    ];
    expect(fitContext(system, history, 1_000)).toEqual([system, ...history]);
    expect(fitContext(system, history, 70).map((t) => t.content[0])).toEqual(["s", "b", "c"]);
    expect(fitContext(system, history, 10).map((t) => t.content[0])).toEqual(["s", "c"]);
  });

  it("calls a gap with the provider's bill only above 2%, and never below a cent", () => {
    expect(spendGap(0, 0)).toEqual({ gapMicroUsd: 0, over: false });
    expect(spendGap(5_000, 14_000).over).toBe(false);
    expect(spendGap(0, 10_001).over).toBe(true);
    expect(spendGap(10_000_000, 10_200_000).over).toBe(false);
    expect(spendGap(10_000_000, 10_300_000)).toEqual({ gapMicroUsd: 300_000, over: true });
  });
});
