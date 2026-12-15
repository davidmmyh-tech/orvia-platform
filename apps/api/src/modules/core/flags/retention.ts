/** Retention rules of the flags module (data-retention.md): flags are kept, one current row each. */
import { keep, moduleRules } from "@/infra/retention/retention-rule";

export const flagsRules = moduleRules("flags", [
  keep({ id: "flags.flags", model: "FeatureFlag", personalData: false, description: "Feature flags: one current row per flag.", reason: "The current state of each switch, one row per flag declared in code. Its history is in the audit trail. There is nothing to age out.", reviewBy: "2027-12-01" }),
]);
