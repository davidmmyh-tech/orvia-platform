import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { AccountLimitsSection } from "./account-limits.section";

const limits = (overrides: object[] = []) => ({
  trial: { startsAt: "2026-01-01T10:00:00.000Z", endsAt: "2026-01-15T10:00:00.000Z", days: 14, replacedAt: null },
  usage: {
    plan: "trial",
    trialEndsAt: "2026-01-15T10:00:00.000Z",
    enforced: true,
    features: [
      { feature: "users", limit: { unlimited: false, max: 2 }, used: 2, overridden: false },
      { feature: "workspaces", limit: { unlimited: false, max: 1 }, used: 1, overridden: overrides.length > 0 },
      { feature: "aiCredits", limit: { unlimited: true, max: null }, used: null, overridden: false },
    ],
  },
  overrides,
});

describe("AccountLimitsSection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the trial and usage; an override needs a number or unlimited, and a reason", async () => {
    const override = { feature: "workspaces", limit: { unlimited: true, max: null }, reason: "Agency pilot", setAt: "2026-01-02T10:00:00.000Z", setByName: "Test Admin" };
    const requests = mockApi({
      "GET /v1/admin/customer-accounts/a1/limits": () => ok(limits()),
      "PUT /v1/admin/customer-accounts/a1/overrides/workspaces": () => ok(limits([override])),
    });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    expect(await screen.findByText(/Trial of 14 days/)).toBeInTheDocument();
    const row = screen.getByRole("rowheader", { name: "Workspaces" }).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: "Override" }));
    fireEvent.click(screen.getByRole("button", { name: "Save override" }));
    expect(await screen.findByText(/Set a whole number/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Unlimited"));
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), { target: { value: "Agency pilot" } });
    fireEvent.click(screen.getByRole("button", { name: "Save override" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Saved.");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ limit: { unlimited: true, max: null }, reason: "Agency pilot" });
    expect(await screen.findByText(/Unlimited: Agency pilot/)).toBeInTheDocument();
  });

  it("moves the trial's end, keeping its time of day", async () => {
    const requests = mockApi({
      "GET /v1/admin/customer-accounts/a1/limits": () => ok(limits()),
      "PUT /v1/admin/customer-accounts/a1/trial-end": () => ok(limits()),
    });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Change end" }));
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), { target: { value: "Asked for more time" } });
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Changed.");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ endsAt: "2026-01-15T10:00:00.000Z", reason: "Asked for more time" });
  });
});
