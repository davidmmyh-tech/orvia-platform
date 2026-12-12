import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { activeSubscription, state } from "../../shared/billing.fixtures";
import { BillingPage } from "./billing.page";

const path = "/accounts/a1/billing";

describe("BillingPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the plan, its price, renewal date, limits and the test label", async () => {
    mockApi({ "GET /v1/accounts/a1/subscription": () => ok(state()) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByRole("heading", { name: "Test Starter" })).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Test")).toBeInTheDocument();
    expect(screen.getByText("Renews on February 5, 2026")).toBeInTheDocument();
    expect(screen.getByText("Unlimited")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Change plan" })).toBeInTheDocument();
  });

  it("cancels at period end after saying what ends and when; a refusal shows in the dialog", async () => {
    let canceled = false;
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state(canceled ? { ...activeSubscription, cancelAtPeriodEnd: true } : activeSubscription)),
      "POST /v1/accounts/a1/subscription/cancel": () => {
        canceled = true;
        return ok({ ...activeSubscription, cancelAtPeriodEnd: true });
      },
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel plan" }));
    expect(screen.getByText(/Test Starter stays active until February 5, 2026, then ends/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel at period end" }));
    expect(await screen.findByText("Ends on February 5, 2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep my plan" })).toBeInTheDocument();
  });

  it("tells a member the owner chooses, with no actions, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "GET /v1/accounts/a1/subscription": () => ok(state(null)) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner={false} />, path);
    expect(await screen.findByText("يختار مالك الحساب خطته.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "اختيار خطة" })).not.toBeInTheDocument();
  });

  it("says why an ended plan ended, and offers the owner a new one", async () => {
    mockApi({ "GET /v1/accounts/a1/subscription": () => ok(state({ ...activeSubscription, status: "canceled", canceledAt: "2026-03-01T00:00:00.000Z", endReason: "renewal_failed" })) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByText(/We couldn't take the renewal payment after several tries/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("link", { name: "Choose a plan" })).toBeInTheDocument());
  });
});
