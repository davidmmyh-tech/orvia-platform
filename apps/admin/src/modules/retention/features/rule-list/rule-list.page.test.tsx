import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { RetentionOverview, RetentionRule } from "../../shared/retention-queries";
import { RuleListPage } from "./rule-list.page";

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

const runs = rule({
  id: "retention.runs",
  target: "RetentionRun",
  field: "startedAt",
  days: 365,
  description: "The record of each retention run is deleted 12 months after the run.",
  lastRun: { id: "id-run-1", ruleId: "retention.runs", mode: "live", status: "ok", startedAt: "2026-01-05T09:00:00.000Z", finishedAt: "2026-01-05T09:00:01.000Z", rowsDeleted: 4, rowsAnonymised: 0, moreLeft: false, errorCode: null, requestedById: null },
});
const kept = rule({
  id: "test.kept",
  kind: "keep",
  target: "TestSetting",
  personalData: true,
  scheduled: false,
  description: "Settings are kept.",
  reason: "Kept as the record of what was configured, for support.",
  reviewBy: "2027-06-01",
  legalBasis: "A test duty.",
});
const cascade = rule({ id: "test.children", kind: "withParent", target: "TestChild", parent: "TestParent", scheduled: false, description: "Children go with their parent." });

const overview = (over: Partial<RetentionOverview> = {}): RetentionOverview => ({ paused: false, nextRunAt: "2026-01-06T03:00:00.000Z", rules: [runs, kept, cascade], ...over });

const renderPage = () =>
  renderWithApp(
    <RuleListPage action={(entry) => <span>action {entry.id}</span>} pauseLink={<a href="/flags">Pause or resume</a>}>
      <p>history</p>
    </RuleListPage>,
  );
const rowOf = async (id: string) => (await screen.findByText(id)).closest("tr")!;

describe("RuleListPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("lists each rule with what it covers, what happens, its last run and its action", async () => {
    mockApi({ "GET /v1/admin/retention": () => ok(overview()) });
    renderPage();

    const row = await rowOf("retention.runs");
    expect(within(row).getByText("RetentionRun")).toBeInTheDocument();
    expect(within(row).getByText("Deleted 365 days after startedAt")).toBeInTheDocument();
    expect(within(row).getByText("Ran")).toBeInTheDocument();
    expect(within(row).getByText("Deleted 4 rows")).toBeInTheDocument();
    expect(within(row).getByText("action retention.runs")).toBeInTheDocument();
    expect(within(row).queryByText("Personal data")).not.toBeInTheDocument();
    expect(screen.getByText(/Next daily run: /)).toBeInTheDocument();
    expect(screen.getByText("history")).toBeInTheDocument();
  });

  it("a kept rule shows its reason, basis and review date, and has nothing to run", async () => {
    mockApi({ "GET /v1/admin/retention": () => ok(overview()) });
    renderPage();

    const row = await rowOf("test.kept");
    expect(within(row).getByText("Personal data")).toBeInTheDocument();
    expect(within(row).getByText("Kept. Review by 2027-06-01")).toBeInTheDocument();
    expect(within(row).getByText("Kept as the record of what was configured, for support.")).toBeInTheDocument();
    expect(within(row).getByText("Basis: A test duty.")).toBeInTheDocument();
    expect(within(row).getByText("Nothing to run")).toBeInTheDocument();
    expect(within(row).queryByText("action test.kept")).not.toBeInTheDocument();

    expect(within(await rowOf("test.children")).getByText("Done by the database")).toBeInTheDocument();
  });

  it("says so when retention is paused, with the way to resume", async () => {
    mockApi({ "GET /v1/admin/retention": () => ok(overview({ paused: true })) });
    renderPage();

    expect(await screen.findByText("Retention is paused")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pause or resume" })).toBeInTheDocument();
    expect(screen.queryByText(/Next daily run/)).not.toBeInTheDocument();
  });

  it("says when the daily run has no schedule yet", async () => {
    mockApi({ "GET /v1/admin/retention": () => ok(overview({ nextRunAt: null })) });
    renderPage();
    expect(await screen.findByText(/no schedule yet/)).toBeInTheDocument();
  });

  it("says why when the rules cannot load", async () => {
    mockApi({ "GET /v1/admin/retention": () => apiError(403, "forbidden") });
    renderPage();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
