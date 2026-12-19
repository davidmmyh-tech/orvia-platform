import { Badge } from "@orvistra/ui/ui/badge";
import type { RuleStatus } from "../../shared/monitoring.service";

/** The badge a stat card shows while the rule watching its value is above its limit. */
export function ruleBadge(state: RuleStatus["state"] | undefined) {
  if (state === "pending") return <Badge variant="warn">Watch</Badge>;
  if (state === "firing") return <Badge variant="bad">Alert</Badge>;
  return undefined;
}
