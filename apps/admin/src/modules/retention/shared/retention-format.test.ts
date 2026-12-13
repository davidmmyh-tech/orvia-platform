import { describe, expect, it } from "vitest";
import { notScheduledText, runLabel, runResult, runTone, settingText } from "./retention-format";
import type { RetentionRule, RetentionRun } from "./retention.service";

const rule = (over: Partial<RetentionRule>): RetentionRule => ({
  id: "test.rule",
  module: "test",
  kind: "age",
  target: "TestModel",
  personalData: false,
  description: "A test rule.",
  scheduled: true,
  field: null,
  days: null,
  parent: null,
  fields: null,
  trigger: null,
  reason: null,
  reviewBy: null,
  legalBasis: null,
  period: null,
  setBy: null,
  lastRun: null,
  lastDryRun: null,
  ...over,
});

const run = (over: Partial<RetentionRun>): RetentionRun => ({
  id: "id-run-1",
  ruleId: "test.rule",
  mode: "live",
  status: "ok",
  startedAt: "2026-01-05T09:00:00.000Z",
  finishedAt: "2026-01-05T09:00:01.000Z",
  rowsDeleted: 0,
  rowsAnonymised: 0,
  moreLeft: false,
  errorCode: null,
  requestedById: null,
  ...over,
});

describe("settingText", () => {
  it("says what each kind does", () => {
    expect(settingText(rule({ kind: "expire", field: "expiresAt" }))).toBe("Deleted once expiresAt has passed");
    expect(settingText(rule({ kind: "age", field: "startedAt", days: 365 }))).toBe("Deleted 365 days after startedAt");
    expect(settingText(rule({ kind: "age", field: "createdAt", days: 1 }))).toBe("Deleted 1 day after createdAt");
    expect(settingText(rule({ kind: "withParent", parent: "Workspace" }))).toBe("Deleted with its Workspace");
    expect(settingText(rule({ kind: "anonymise", fields: ["before", "after"], trigger: "age", field: "occurredAt", days: 365 }))).toBe("before, after cleared 365 days after occurredAt");
    expect(settingText(rule({ kind: "anonymise", fields: ["authorId"], trigger: "account-deleted" }))).toBe("authorId cleared when the account is deleted");
    expect(settingText(rule({ kind: "keep", reviewBy: "2027-06-01" }))).toBe("Kept. Review by 2027-06-01");
    expect(settingText(rule({ kind: "external", period: "30 days", setBy: "deploy/backup/backup.sh" }))).toBe("30 days, set in deploy/backup/backup.sh");
    expect(settingText(rule({ kind: "custom" }))).toBe("Its own logic, in the owning module");
  });
});

describe("notScheduledText", () => {
  it("says who applies a rule the daily run does not", () => {
    expect(notScheduledText(rule({ kind: "withParent" }))).toBe("Done by the database");
    expect(notScheduledText(rule({ kind: "anonymise", trigger: "account-deleted" }))).toBe("Done by the account purge");
    expect(notScheduledText(rule({ kind: "external" }))).toBe("Set outside the app");
    expect(notScheduledText(rule({ kind: "keep" }))).toBe("Nothing to run");
  });
});

describe("run text", () => {
  it("a live run says what it did", () => {
    expect(runResult(run({ rowsDeleted: 12 }))).toBe("Deleted 12 rows");
    expect(runResult(run({ rowsDeleted: 0 }))).toBe("Deleted 0 rows");
    expect(runResult(run({ rowsAnonymised: 1 }))).toBe("Cleared 1 row");
    expect(runResult(run({ rowsDeleted: 1500, moreLeft: true }))).toBe("Deleted 1,500 rows; more left for the next run");
    expect(runLabel(run({}))).toBe("Ran");
    expect(runTone(run({}))).toBe("ok");
  });

  it("a dry run says what a live run would do", () => {
    expect(runResult(run({ mode: "dry", rowsDeleted: 3 }))).toBe("Would delete 3 rows");
    expect(runResult(run({ mode: "dry", rowsAnonymised: 2 }))).toBe("Would clear 2 rows");
    expect(runLabel(run({ mode: "dry" }))).toBe("Dry run");
    expect(runTone(run({ mode: "dry" }))).toBe("info");
  });

  it("a failed run shows its code, a paused one why it was skipped", () => {
    expect(runResult(run({ status: "failed", errorCode: "retention_rule_failed" }))).toBe("Stopped with retention_rule_failed");
    expect(runTone(run({ status: "failed" }))).toBe("bad");
    expect(runLabel(run({ status: "failed" }))).toBe("Failed");
    expect(runResult(run({ status: "paused" }))).toBe("Skipped: retention was paused");
    expect(runTone(run({ status: "paused" }))).toBe("off");
    expect(runLabel(run({ status: "paused" }))).toBe("Paused");
  });
});
