import type {
  MonitoringOverview,
  MonitoringSample,
  RuleId,
  RuleStatus,
} from "../../shared/monitoring.service";

/** Pure rules of the overview page: which unit each value has, and what the rules add up to. */

export type Unit = "percent" | "ms";

/** The unit of each rule's value and threshold. */
export const RULE_UNITS = {
  eventLoop: "ms",
  heap: "percent",
  hostMemory: "percent",
  disk: "percent",
  cpu: "percent",
  serverErrors: "percent",
  database: "ms",
} as const satisfies Record<RuleId, Unit>;

export const RULE_LABELS = {
  eventLoop: "Event-loop delay (p99)",
  heap: "Heap use",
  hostMemory: "Server memory",
  disk: "Disk space",
  cpu: "CPU",
  serverErrors: "Server error rate (from 20 requests a minute)",
  database: "Database response (no answer counts)",
} as const satisfies Record<RuleId, string>;

export type OverallState = { state: RuleStatus["state"]; count: number };

/** The worst state of all rules, and how many rules are in it. */
export function overallState(rules: RuleStatus[]): OverallState {
  for (const state of ["firing", "pending"] as const) {
    const count = rules.filter((rule) => rule.state === state).length;
    if (count > 0) return { state, count };
  }
  return { state: "ok", count: 0 };
}

export type ChartSpec = {
  id: string;
  label: string;
  value: (sample: MonitoringSample) => number | null;
  unit: Unit | "count";
  rule?: RuleId;
  /** A share of a whole (CPU, memory): the scale always runs to 100 %. Error rates fit their data. */
  fullScale?: boolean;
};

/** The charts of the live history, in reading order. Each has one series and its own scale. */
export const CHARTS: ChartSpec[] = [
  {
    id: "cpu",
    label: "CPU",
    value: (s) => s.cpuPercent,
    unit: "percent",
    rule: "cpu",
    fullScale: true,
  },
  {
    id: "heap",
    label: "Heap",
    value: (s) => s.heapPercent,
    unit: "percent",
    rule: "heap",
    fullScale: true,
  },
  {
    id: "hostMemory",
    label: "Server memory",
    value: (s) => s.hostMemoryPercent,
    unit: "percent",
    rule: "hostMemory",
    fullScale: true,
  },
  {
    id: "eventLoop",
    label: "Event-loop delay (p99)",
    value: (s) => s.eventLoopLagP99Ms,
    unit: "ms",
    rule: "eventLoop",
  },
  { id: "requests", label: "Requests a minute", value: (s) => s.requestsPerMinute, unit: "count" },
  {
    id: "errors",
    label: "Server error rate",
    value: (s) => s.serverErrorRatePercent,
    unit: "percent",
    rule: "serverErrors",
  },
  {
    id: "database",
    label: "Database response",
    value: (s) => s.dbPingMs,
    unit: "ms",
    rule: "database",
  },
];

export function ruleById(overview: MonitoringOverview | undefined, id: RuleId) {
  return {
    status: overview?.rules.find((rule) => rule.id === id),
    setting: overview?.ruleSettings.find((rule) => rule.id === id),
  };
}
