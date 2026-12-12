import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithRouter } from "@/test/render";
import { PlanBanner } from "./plan-banner";
import type { Me } from "./session";

const account = (extra: Partial<Me["accounts"][number]> = {}): Me["accounts"][number] => ({
  id: "a1",
  role: "owner",
  billingCountry: "EG",
  currency: "EGP",
  deletionScheduledFor: null,
  workspaceNames: [],
  suspension: null,
  region: "egypt",
  subscription: null,
  plan: "trial",
  trialEndsAt: "2026-01-20T10:00:00.000Z",
  ...extra,
});
const now = new Date("2026-01-18T10:00:00.000Z");

describe("PlanBanner", () => {
  afterEach(() => window.localStorage.clear());

  it("shows the trial's end in its last 3 days, with Choose a plan for the owner", async () => {
    await renderWithRouter(<PlanBanner account={account()} now={now} />, "/");
    expect(await screen.findByText("Your free trial ends on January 20, 2026.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
  });

  it("shows nothing earlier in the trial, or with a plan", async () => {
    const { container } = await renderWithRouter(
      <>
        <PlanBanner account={account({ trialEndsAt: "2026-02-20T10:00:00.000Z" })} now={now} />
        <PlanBanner account={account({ plan: "subscription", trialEndsAt: null })} now={now} />
      </>,
      "/",
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("says what still works with no plan; members get no button; in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<PlanBanner account={account({ plan: "none", trialEndsAt: null, role: "member" })} now={now} />, "/");
    expect(await screen.findByText(/لا توجد خطة لهذا الحساب/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
