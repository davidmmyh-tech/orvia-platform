/** Log event names of the monitoring module (backend-logging skill, rule 7). */
export const MonitoringEvent = {
  sampleFailed: "monitoring.sample_failed",
  ruleFiring: "monitoring.rule_firing",
  ruleResolved: "monitoring.rule_resolved",
} as const;
