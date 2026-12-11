import { ALERT_RULES, type AlertRule, evaluateRule } from "./alert-rules";
import type { MonitoringSample } from "./sample";

const rule = (id: AlertRule["id"]) => ALERT_RULES.find((r) => r.id === id)!;

const calm: Omit<MonitoringSample, "at"> = {
  cpuPercent: 10,
  heapPercent: 20,
  rssMb: 200,
  hostMemoryPercent: 40,
  diskPercent: 30,
  eventLoopLagP99Ms: 15,
  dbPingMs: 3,
  requestsPerMinute: 100,
  serverErrorRatePercent: 0,
};

/** One sample every 5 s from 09:00:00, each with the given overrides. */
function series(...overrides: Partial<MonitoringSample>[]): MonitoringSample[] {
  return overrides.map((override, i) => ({ ...calm, at: new Date(Date.UTC(2026, 11, 11, 9, 0, i * 5)).toISOString(), ...override }));
}

const repeat = (n: number, sample: Partial<MonitoringSample>) => Array.from({ length: n }, () => sample);

describe("evaluateRule", () => {
  it("is ok with no samples, or when the newest sample is under the threshold", () => {
    expect(evaluateRule(rule("cpu"), []).state).toBe("ok");
    expect(evaluateRule(rule("cpu"), series(...repeat(100, { cpuPercent: 95 }), {})).state).toBe("ok");
  });

  it("is pending until the breach has lasted its whole duration, then firing", () => {
    // cpu: above 90 for 300 s. 61 samples 5 s apart span exactly 300 s.
    const pending = evaluateRule(rule("cpu"), series({}, ...repeat(60, { cpuPercent: 95 })));
    expect(pending).toMatchObject({ state: "pending", value: 95 });
    const firing = evaluateRule(rule("cpu"), series({}, ...repeat(61, { cpuPercent: 95 })));
    expect(firing).toMatchObject({ state: "firing", since: "2026-12-11T09:00:05.000Z" });
  });

  it("starts over after a sample under the threshold", () => {
    const samples = series(...repeat(40, { cpuPercent: 95 }), { cpuPercent: 50 }, ...repeat(40, { cpuPercent: 95 }));
    expect(evaluateRule(rule("cpu"), samples).state).toBe("pending");
  });

  it("counts an unanswered database as a breach", () => {
    expect(evaluateRule(rule("database"), series(...repeat(25, { dbPingMs: null }))).state).toBe("firing");
  });

  it("does not count an unread disk", () => {
    expect(evaluateRule(rule("disk"), series(...repeat(200, { diskPercent: null }))).state).toBe("ok");
  });

  it("ignores the 5xx rate under 20 requests a minute, without breaking a streak", () => {
    expect(evaluateRule(rule("serverErrors"), series(...repeat(80, { serverErrorRatePercent: 50, requestsPerMinute: 5 }))).state).toBe("ok");
    const streak = series(...repeat(40, { serverErrorRatePercent: 5 }), { serverErrorRatePercent: 50, requestsPerMinute: 2 }, ...repeat(40, { serverErrorRatePercent: 5 }));
    expect(evaluateRule(rule("serverErrors"), streak).state).toBe("firing");
  });
});
