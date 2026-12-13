import { costOf, creditsFor, estimateTokens, fitContext, maxCostOf, pricesFrom } from "./ai-cost-rules";

// $0.50 per million tokens in, $1.50 out; one credit covers $0.001.
const PRICES = { inputMicroUsdPerMTok: 500_000, outputMicroUsdPerMTok: 1_500_000, creditMicroUsd: 1_000 };

describe("AI cost rules", () => {
  it("has prices only once all three are set", () => {
    expect(pricesFrom(null)).toBeNull();
    expect(pricesFrom({ ...PRICES, creditMicroUsd: null })).toBeNull();
    expect(pricesFrom({ ...PRICES, inputMicroUsdPerMTok: null })).toBeNull();
    expect(pricesFrom({ ...PRICES, creditMicroUsd: 0 })).toBeNull();
    expect(pricesFrom(PRICES)).toEqual(PRICES);
    // A free model: tokens at 0 are a price.
    expect(pricesFrom({ ...PRICES, inputMicroUsdPerMTok: 0, outputMicroUsdPerMTok: 0 })).not.toBeNull();
  });

  it("prices tokens, rounded up; a provider's own cost wins", () => {
    expect(costOf({ inputTokens: 1_000, outputTokens: 1_000, costMicroUsd: null }, PRICES)).toBe(2_000);
    expect(costOf({ inputTokens: 1, outputTokens: 0, costMicroUsd: null }, PRICES)).toBe(1);
    expect(costOf({ inputTokens: 1_000, outputTokens: 1_000, costMicroUsd: 7_777 }, PRICES)).toBe(7_777);
  });

  it("turns cost into credits, rounded up, at least 1", () => {
    expect(creditsFor(2_000, PRICES)).toBe(2);
    expect(creditsFor(2_001, PRICES)).toBe(3);
    expect(creditsFor(0, PRICES)).toBe(1);
  });

  it("holds the most an action may cost: its input estimated high, and every token it may write", () => {
    expect(estimateTokens("abcd")).toBe(2);
    const turns = [{ role: "user" as const, content: "x".repeat(2_000) }];
    // 1,000 tokens in ($0.0005) and 1,000 out ($0.0015).
    expect(maxCostOf(turns, 1_000, PRICES)).toBe(2_000);
  });

  it("sends the newest messages that fit, always the last one, after the system turn", () => {
    const system = { role: "system" as const, content: "sys" };
    const history = [
      { role: "user" as const, content: "a".repeat(100) },
      { role: "assistant" as const, content: "b".repeat(100) },
      { role: "user" as const, content: "c".repeat(100) },
    ];
    expect(fitContext(system, history, 1_000)).toEqual([system, ...history]);
    expect(fitContext(system, history, 110).map((t) => t.content[0])).toEqual(["s", "b", "c"]);
    expect(fitContext(system, history, 10).map((t) => t.content[0])).toEqual(["s", "c"]);
  });
});
