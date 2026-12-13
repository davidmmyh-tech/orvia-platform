import { age, external, moduleRules } from "../../../infra/retention/retention-rule";

/** The retention module's own data (docs/features/data-retention.md). */
export const retentionRules = moduleRules("retention", [
  age({
    id: "retention.runs",
    model: "RetentionRun",
    personalData: false,
    field: "startedAt",
    days: 365,
    description: "The record of each retention run (counts only) is deleted 12 months after the run.",
  }),
  // What is kept outside the database. Nothing here runs: each is set where `setBy` says.
  external({
    id: "platform.backups",
    system: "backups",
    personalData: true,
    period: "30 days",
    setBy: "deploy/backup/backup.sh",
    description: "Encrypted database backups. A deleted row stays in a backup until that backup is pruned.",
  }),
  external({
    id: "platform.logs",
    system: "application-logs",
    personalData: true,
    period: "5 files of 10 MB per container, the oldest dropped",
    setBy: "deploy/compose.prod.yml and deploy/compose.staging.yml (x-logging)",
    description: "The containers' output on the server: ids and event names, capped by size and not by age.",
  }),
  external({
    id: "platform.finished_jobs",
    system: "redis-jobs",
    personalData: true,
    period: "7 days",
    setBy: "apps/api/src/infra/queue/queue.module.ts (FINISHED_JOB_KEEP_SECONDS)",
    description: "Finished and failed background jobs in Redis; email jobs hold an address.",
  }),
]);
