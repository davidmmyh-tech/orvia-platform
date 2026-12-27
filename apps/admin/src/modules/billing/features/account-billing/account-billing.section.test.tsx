import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { AccountBillingSection } from "./account-billing.section";

const none = { subscription: null, givenPlan: null, periods: [], payments: [], refundRequests: [] };
const given = {
  ...none,
  subscription: { status: "active", simulated: false, package: { key: "starter" }, period: "month_1", currentPeriod: { name: { en: "Test starter" } }, cancelAtPeriodEnd: false, scheduledChange: null, nextPeriod: null, endReason: null },
  givenPlan: { givenAt: "2026-01-05T09:00:00.000Z", givenByName: "Test Admin", reason: "Pilot customer", canEnd: true },
  periods: [{ number: 1, startsAt: "2026-01-05T09:00:00.000Z", endsAt: "2026-02-05T09:00:00.000Z", name: { en: "Test starter" }, period: "month_1", amount: 0, currency: "EGP", given: true }],
};
const show = (billing: object) => {
  mockApi({ "GET /v1/admin/customer-accounts/a1/billing": () => ok(billing) });
  renderWithApp(<AccountBillingSection accountId="a1" givePlan="Give a plan" endPlan="End plan" />);
};

describe("a given plan on the account's page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("says who gave it and why, with the way to end it and no way to give another", async () => {
    show(given);
    expect(await screen.findByText(/^Given free .* by Test Admin: Pilot customer$/)).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Given free" })).toBeInTheDocument();
    expect(screen.getByText(/End plan/)).toBeInTheDocument();
    expect(screen.queryByText(/Give a plan/)).not.toBeInTheDocument();
  });

  it("does not offer to end it once the next period is paid or being paid", async () => {
    show({ ...given, givenPlan: { ...given.givenPlan, canEnd: false } });
    expect(await screen.findByText(/by Test Admin/)).toBeInTheDocument();
    expect(screen.queryByText(/End plan/)).not.toBeInTheDocument();
  });

  it("offers to give one while the account has none", async () => {
    show(none);
    expect(await screen.findByText(/Give a plan/)).toBeInTheDocument();
  });
});
