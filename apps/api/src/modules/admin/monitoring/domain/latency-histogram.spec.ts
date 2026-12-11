import { LatencyHistogram } from "./latency-histogram";

describe("LatencyHistogram", () => {
  it("reports 0 with nothing recorded", () => {
    expect(new LatencyHistogram().percentile(0.95)).toBe(0);
  });

  it("reports the upper bound of the bucket a percentile falls in", () => {
    const histogram = new LatencyHistogram();
    for (let i = 0; i < 95; i += 1) histogram.record(8); // ≤ 10 ms
    for (let i = 0; i < 5; i += 1) histogram.record(400); // ≤ 500 ms
    expect(histogram.percentile(0.5)).toBe(10);
    expect(histogram.percentile(0.95)).toBe(10);
    expect(histogram.percentile(0.99)).toBe(500);
  });

  it("reports the slowest call above the last bucket, and merges", () => {
    const a = new LatencyHistogram();
    a.record(9_000);
    const b = new LatencyHistogram();
    b.record(3);
    b.merge(a);
    expect(b.count).toBe(2);
    expect(b.max).toBe(9_000);
    expect(b.percentile(1)).toBe(9_000);
  });
});
