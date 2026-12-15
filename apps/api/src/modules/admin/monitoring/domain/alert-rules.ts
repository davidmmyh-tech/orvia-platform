/**
 * The monitoring rules and how a sample is judged against one (server-monitoring.md): which number a
 * rule watches, its limit, and whether it is breached. Pure.
 */
import type { MonitoringSample } from "./sample";

/**
 * Alert rules (docs/features/server-monitoring.md). A rule fires when its metric stays above the
 * threshold for its whole duration. Thresholds are the defaults of the portal this is modelled on.
 */
export type RuleMetric = Exclude<keyof MonitoringSample, "at" | "rssMb" | "requestsPerMinute">;

export type AlertRule = {
  id: "eventLoop" | "heap" | "hostMemory" | "disk" | "cpu" | "serverErrors" | "database";
  metric: RuleMetric;
  threshold: number;
  forSeconds: number;
  /** The rate only counts when at least this many requests were made in the minute. */
  minRequestsPerMinute?: number;
};

export const ALERT_RULES: readonly AlertRule[] = [
  { id: "eventLoop", metric: "eventLoopLagP99Ms", threshold: 200, forSeconds: 120 },
  { id: "heap", metric: "heapPercent", threshold: 85, forSeconds: 300 },
  { id: "hostMemory", metric: "hostMemoryPercent", threshold: 90, forSeconds: 300 },
  { id: "disk", metric: "diskPercent", threshold: 85, forSeconds: 600 },
  { id: "cpu", metric: "cpuPercent", threshold: 90, forSeconds: 300 },
  { id: "serverErrors", metric: "serverErrorRatePercent", threshold: 2, forSeconds: 300, minRequestsPerMinute: 20 },
  { id: "database", metric: "dbPingMs", threshold: 500, forSeconds: 120 },
];

export type RuleState = "ok" | "pending" | "firing";

export type RuleStatus = {
  id: AlertRule["id"];
  state: RuleState;
  /** The newest value of the metric; null when it was not measured. */
  value: number | null;
  /** When the current breach started (ISO), for pending and firing rules. */
  since: string | null;
};

/** The value a sample gives a rule, and whether it breaches the rule. null means "not counted". */
function breaches(rule: AlertRule, sample: MonitoringSample): boolean | null {
  if (rule.minRequestsPerMinute !== undefined && sample.requestsPerMinute < rule.minRequestsPerMinute) return null;
  const value = sample[rule.metric];
  // An unanswered database is a breach; an unread disk is not counted.
  if (value === null) return rule.metric === "dbPingMs" ? true : null;
  return value > rule.threshold;
}

/**
 * Evaluates one rule over the live history, oldest first. Walks back from the newest sample
 * while samples breach; the breach is firing when it has lasted `forSeconds`. Samples that
 * are not counted leave the streak as it is.
 */
export function evaluateRule(rule: AlertRule, samples: readonly MonitoringSample[]): RuleStatus {
  const latest = samples[samples.length - 1];
  const value = latest ? latest[rule.metric] : null;
  let since: string | null = null;
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const result = breaches(rule, samples[i]!);
    if (result === null) continue;
    if (!result) break;
    since = samples[i]!.at;
  }
  if (since === null || !latest) return { id: rule.id, state: "ok", value, since: null };
  const durationMs = Date.parse(latest.at) - Date.parse(since);
  const firing = durationMs >= rule.forSeconds * 1000;
  return { id: rule.id, state: firing ? "firing" : "pending", value, since };
}

export function evaluateRules(samples: readonly MonitoringSample[]): RuleStatus[] {
  return ALERT_RULES.map((rule) => evaluateRule(rule, samples));
}
