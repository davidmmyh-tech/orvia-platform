import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { AccountLinesSection } from "./account-lines.section";

const empty = {
  region: "egypt",
  open: true,
  paymentsOpen: true,
  simulated: true,
  covered: { workspaces: 1, websites: 0 },
  offers: [],
  credits: null,
  slots: [],
  renewal: null,
  locked: [],
};
const filled = {
  ...empty,
  slots: [
    { id: "s1", feature: "workspaces", monthlyPrice: 19_900, currency: "EGP", startedAt: "2026-01-05T09:00:00.000Z", paidUntil: "2026-02-05T09:00:00.000Z", renews: true, usedBy: "Second shop" },
    { id: "s2", feature: "websites", monthlyPrice: 29_900, currency: "EGP", startedAt: "2026-01-05T09:00:00.000Z", paidUntil: "2026-02-05T09:00:00.000Z", renews: false, usedBy: null },
  ],
  credits: { now: { blocks: 1, credits: 500 }, next: 2, offer: { monthlyPrice: 9_900, amount: 9_900, credits: 500 }, max: 50, unavailable: null },
  renewal: {
    renewsAt: "2026-02-05T09:00:00.000Z",
    period: "month_1",
    planAmount: 34_900,
    currency: "EGP",
    total: 74_600,
    lines: [
      { feature: "workspaces", amount: 19_900, monthlyPrice: 19_900, credits: null, days: null, workspaceName: "Second shop" },
      { feature: "aiCredits", amount: 9_900, monthlyPrice: 9_900, credits: 500, days: null, workspaceName: null },
      { feature: "aiCredits", amount: 9_900, monthlyPrice: 9_900, credits: 500, days: null, workspaceName: null },
    ],
    workspaces: [
      { id: "w1", name: "Test Business 1", keep: true, stays: true, websiteOn: false, keepWebsite: true, websiteStays: false },
      { id: "w3", name: "Third shop", keep: false, stays: false, websiteOn: false, keepWebsite: true, websiteStays: false },
    ],
    slots: { workspaces: { now: 1, free: 0, renewing: 1, freeRenewing: 0 }, websites: { now: 1, free: 1, renewing: 0, freeRenewing: 0 } },
  },
  locked: [{ id: "w4", name: "Fourth shop", lockedAt: "2026-01-20T09:00:00.000Z" }],
};
const LINES = "GET /v1/admin/customer-accounts/a1/lines";

describe("AccountLinesSection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists each slot with who uses it, the next renewal line by line, and the locked workspaces", async () => {
    mockApi({ [LINES]: () => ok(filled) });
    renderWithApp(<AccountLinesSection accountId="a1" />);
    expect(await screen.findByRole("rowheader", { name: "Extra workspace" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Second shop" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Free" })).toBeInTheDocument();
    expect(screen.getByText("Renews")).toBeInTheDocument();
    expect(screen.getByText("Stops")).toBeInTheDocument();
    expect(screen.getByText(/Extra workspace \(Second shop\): EGP\s?199/)).toBeInTheDocument();
    expect(screen.getByText("Extra monthly credits: 500 now (blocks: 1); blocks from the next period: 2.")).toBeInTheDocument();
    expect(screen.getByText(/Extra monthly credits \(1,000 in 2 blocks\): EGP\s?198/)).toBeInTheDocument();
    expect(screen.getByText(/Total: EGP\s?746/)).toBeInTheDocument();
    expect(screen.getByText("Locked at this renewal: Third shop.")).toBeInTheDocument();
    expect(screen.getByText(/Fourth shop, since/)).toBeInTheDocument();
    expect(screen.getByText("The plan covers 1 workspaces and 0 websites with no slot.")).toBeInTheDocument();
  });

  it("says so when there is no slot and no renewal", async () => {
    mockApi({ [LINES]: () => ok(empty) });
    renderWithApp(<AccountLinesSection accountId="a1" />);
    expect(await screen.findByText("No paid slots.")).toBeInTheDocument();
    expect(screen.getByText("No renewal is coming.")).toBeInTheDocument();
  });

  it("shows loading rows, then a failure with a way to try again", async () => {
    mockApi({ [LINES]: () => apiError(403, "forbidden") });
    const { container } = renderWithApp(<AccountLinesSection accountId="a1" />);
    expect(container.querySelector("table[aria-busy]")).not.toBeNull();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
