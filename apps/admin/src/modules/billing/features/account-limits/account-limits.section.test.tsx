import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { AccountLimitsSection } from "./account-limits.section";

const limits = (overrides: object[] = []) => ({
  trial: {
    startsAt: "2026-01-01T10:00:00.000Z",
    endsAt: "2026-01-15T10:00:00.000Z",
    days: 14,
    replacedAt: null,
  },
  usage: {
    plan: "trial",
    trialEndsAt: "2026-01-15T10:00:00.000Z",
    features: [
      {
        feature: "users",
        limit: { unlimited: false, max: 2 },
        used: 2,
        overridden: false,
        addOns: 0,
      },
      {
        feature: "workspaces",
        limit: { unlimited: false, max: 1 },
        used: 1,
        overridden: overrides.length > 0,
        addOns: 2,
      },
      {
        feature: "aiCredits",
        limit: { unlimited: false, max: 100 },
        used: null,
        overridden: false,
        addOns: 0,
      },
    ],
    credits: {
      unlimited: false,
      allowance: 100,
      monthly: 40,
      packs: 500,
      nextResetAt: "2026-02-01T10:00:00.000Z",
    },
  },
  overrides,
  addOns: [
    {
      id: "ao1",
      feature: "workspaces",
      quantity: 2,
      credits: null,
      paymentId: "p1",
      boughtAt: "2026-01-03T10:00:00.000Z",
      removedAt: null,
    },
  ],
});

const entry = {
  id: "e1",
  at: "2026-01-02T10:00:00.000Z",
  kind: "spent",
  monthlyDelta: -60,
  packsDelta: 0,
  monthlyAfter: 40,
  packsAfter: 500,
  paymentId: null,
  detail: null,
};

describe("AccountLimitsSection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows AI credits and add-ons bought; the ledger loads when asked, older pages on demand", async () => {
    const requests = mockApi({
      "GET /v1/admin/customer-accounts/a1/limits": () => ok(limits()),
      "GET /v1/admin/customer-accounts/a1/credit-ledger": (r) =>
        ok(
          new URL(r.url).searchParams.get("before")
            ? {
                items: [
                  {
                    ...entry,
                    id: "e0",
                    kind: "monthly_reset",
                    monthlyDelta: 100,
                    monthlyAfter: 100,
                  },
                ],
                nextCursor: null,
              }
            : { items: [entry], nextCursor: "e1" },
        ),
    });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    expect(await screen.findByText("40 of 100")).toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();
    expect(screen.getByText(/2 × Workspaces/)).toBeInTheDocument();
    expect(requests.some((r) => r.url.includes("credit-ledger"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Show the credit ledger" }));
    expect(await screen.findByRole("rowheader", { name: "Spent" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load older entries" }));
    expect(await screen.findByRole("rowheader", { name: "Monthly reset" })).toBeInTheDocument();
  });

  it("shows the trial and usage; an override needs a number or unlimited, and a reason", async () => {
    const override = {
      feature: "workspaces",
      limit: { unlimited: true, max: null },
      reason: "Agency pilot",
      setAt: "2026-01-02T10:00:00.000Z",
      setByName: "Test Admin",
    };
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
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), {
      target: { value: "Agency pilot" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save override" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Saved.");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      limit: { unlimited: true, max: null },
      reason: "Agency pilot",
    });
    expect(await screen.findByText(/Unlimited: Agency pilot/)).toBeInTheDocument();
  });

  it("moves the trial's end, keeping its time of day", async () => {
    const requests = mockApi({
      "GET /v1/admin/customer-accounts/a1/limits": () => ok(limits()),
      "PUT /v1/admin/customer-accounts/a1/trial-end": () => ok(limits()),
    });
    renderWithApp(<AccountLimitsSection accountId="a1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Change end" }));
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), {
      target: { value: "Asked for more time" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Changed.");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      endsAt: "2026-01-15T10:00:00.000Z",
      reason: "Asked for more time",
    });
  });
});
