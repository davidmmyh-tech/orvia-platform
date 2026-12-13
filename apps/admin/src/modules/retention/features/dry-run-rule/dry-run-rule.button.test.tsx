import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { RetentionRule, RetentionRun } from "../../shared/retention-queries";
import { DryRunRuleButton } from "./dry-run-rule.button";

const rule: RetentionRule = {
  id: "retention.runs",
  module: "retention",
  kind: "age",
  target: "RetentionRun",
  personalData: false,
  description: "A test rule.",
  scheduled: true,
  field: "startedAt",
  days: 365,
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
};

const dry: RetentionRun = {
  id: "id-run-1",
  ruleId: "retention.runs",
  mode: "dry",
  status: "ok",
  startedAt: "2026-01-05T09:00:00.000Z",
  finishedAt: "2026-01-05T09:00:01.000Z",
  rowsDeleted: 7,
  rowsAnonymised: 0,
  moreLeft: false,
  errorCode: null,
  requestedById: "id-admin-1",
};

/** A reply the test releases when it chooses, to look at the screen while the call is on its way. */
function held<T>() {
  let release!: (reply: T) => void;
  const reply = new Promise<T>((resolve) => (release = resolve));
  return { reply, release };
}

const button = () => screen.getByRole("button", { name: "Dry run retention.runs" });

describe("DryRunRuleButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("waits for the API, then shows what the rule would remove", async () => {
    const call = held<ReturnType<typeof ok>>();
    const requests = mockApi({ "POST /v1/admin/retention/rules/retention.runs/dry-run": () => call.reply });
    renderWithApp(<DryRunRuleButton rule={rule} />);

    fireEvent.click(button());
    await waitFor(() => expect(button()).toHaveAttribute("aria-busy", "true"));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    call.release(ok(dry));
    expect(await screen.findByText("Would delete 7 rows")).toBeInTheDocument();
    expect(requests.filter((request) => request.method === "POST")).toHaveLength(1);
  });

  it("shows the last dry run asked before, until a new one answers", () => {
    renderWithApp(<DryRunRuleButton rule={{ ...rule, lastDryRun: { ...dry, rowsDeleted: 2 } }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Would delete 2 rows");
  });

  it("shows a failed count with its code", async () => {
    mockApi({ "POST /v1/admin/retention/rules/retention.runs/dry-run": () => ok({ ...dry, status: "failed", rowsDeleted: 0, errorCode: "retention_rule_failed" }) });
    renderWithApp(<DryRunRuleButton rule={rule} />);

    fireEvent.click(button());
    expect(await screen.findByText("Stopped with retention_rule_failed")).toBeInTheDocument();
  });

  it("says why when the API refuses", async () => {
    mockApi({ "POST /v1/admin/retention/rules/retention.runs/dry-run": () => apiError(409, "conflict") });
    renderWithApp(<DryRunRuleButton rule={rule} />);

    fireEvent.click(button());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
