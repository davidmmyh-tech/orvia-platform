import type { RetentionRule, RetentionRun } from "./retention.service";

/** Pure text helpers of the retention pages. English only, as the admin is. */

const rows = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "row" : "rows"}`;
const days = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "day" : "days"}`;

export const KIND_LABELS: Record<RetentionRule["kind"], string> = {
  expire: "Expire",
  age: "Age",
  withParent: "With parent",
  anonymise: "Clear fields",
  keep: "Keep",
  custom: "Custom",
  external: "Outside system",
};

/** What the rule does, in one line, from its setting. */
export function settingText(rule: RetentionRule): string {
  switch (rule.kind) {
    case "expire":
      return `Deleted once ${rule.field} has passed`;
    case "age":
      return `Deleted ${days(rule.days ?? 0)} after ${rule.field}`;
    case "withParent":
      return `Deleted with its ${rule.parent}`;
    case "anonymise": {
      const fields = (rule.fields ?? []).join(", ");
      return rule.trigger === "age" ? `${fields} cleared ${days(rule.days ?? 0)} after ${rule.field}` : `${fields} cleared when the account is deleted`;
    }
    case "keep":
      return `Kept. Review by ${rule.reviewBy}`;
    case "custom":
      return "Its own logic, in the owning module";
    case "external":
      return `${rule.period}, set in ${rule.setBy}`;
  }
}

/** How a rule that the daily run does not apply gets applied. */
export function notScheduledText(rule: RetentionRule): string {
  if (rule.kind === "withParent") return "Done by the database";
  if (rule.kind === "anonymise") return "Done by the account purge";
  if (rule.kind === "external") return "Set outside the app";
  return "Nothing to run";
}

export type Tone = "ok" | "bad" | "off" | "info";

export const runTone = (run: RetentionRun): Tone => (run.status === "failed" ? "bad" : run.status === "paused" ? "off" : run.mode === "dry" ? "info" : "ok");

export const runLabel = (run: RetentionRun): string => (run.status === "failed" ? "Failed" : run.status === "paused" ? "Paused" : run.mode === "dry" ? "Dry run" : "Ran");

/** What a run did, or for a dry run would do. */
export function runResult(run: RetentionRun): string {
  if (run.status === "paused") return "Skipped: retention was paused";
  if (run.status === "failed") return `Stopped with ${run.errorCode ?? "an error"}`;
  const would = run.mode === "dry" ? "Would " : "";
  const verb = (live: string, dry: string) => (would ? `${would}${dry}` : live);
  const parts = [
    run.rowsDeleted > 0 || run.rowsAnonymised === 0 ? `${verb("Deleted", "delete")} ${rows(run.rowsDeleted)}` : null,
    run.rowsAnonymised > 0 ? `${verb("Cleared", "clear")} ${rows(run.rowsAnonymised)}` : null,
  ].filter(Boolean);
  return `${parts.join(", ")}${run.moreLeft ? "; more left for the next run" : ""}`;
}
