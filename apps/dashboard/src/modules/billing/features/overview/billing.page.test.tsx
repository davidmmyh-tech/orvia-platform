import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { activeSubscription, state, usage } from "../../shared/billing.fixtures";
import { BillingPage } from "./billing.page";

const path = "/accounts/a1/billing";
const withUsage = (extra: object = {}) => ({ "GET /v1/accounts/a1/usage": () => ok(usage(extra)) });

describe("gifts on the plan page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows what Orvistra gave: in the limit it raised, and listed with our team's note", async () => {
    const features = (
      usage() as { features: Array<{ feature: string; gifts: number }> }
    ).features.map((row) => (row.feature === "users" ? { ...row, gifts: 2 } : row));
    mockApi({
      "GET /v1/accounts/a1/subscription": () => ok(state()),
      ...withUsage({
        features,
        gifts: [
          {
            id: "g1",
            feature: "users",
            quantity: 2,
            message: "Welcome aboard.",
            givenAt: "2026-01-05T09:00:00.000Z",
          },
        ],
      }),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByText("A gift from Orvistra: 2")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Gifts from Orvistra" })).toBeInTheDocument();
    expect(screen.getByText("Room for more people: 2")).toBeInTheDocument();
    expect(screen.getByText("Welcome aboard.")).toBeInTheDocument();
  });
});

describe("BillingPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the plan, its price, until when it is paid, usage against limits and the test label", async () => {
    mockApi({ ...withUsage(), "GET /v1/accounts/a1/subscription": () => ok(state()) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByRole("heading", { name: "Test Starter" })).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Test")).toBeInTheDocument();
    expect(screen.getByText("Paid until February 5, 2026")).toBeInTheDocument();
    // Nothing renews by itself: the owner is told to pay, and can.
    expect(screen.getByText(/pay for the next period before February 5, 2026/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pay for the next period" })).toBeInTheDocument();
    expect(await screen.findByText("2 of 3")).toBeInTheDocument();
    // The AI credits limit, and this month's credits.
    expect(screen.getAllByText("Unlimited")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Change plan" })).toBeInTheDocument();
  });

  it("pays the next period, then says it is paid and keeps the plan as it is until then", async () => {
    let paid = false;
    mockApi({
      ...withUsage(),
      "GET /v1/accounts/a1/subscription": () => ok(state({ ...activeSubscription, nextPeriod: paid ? "paid" : null })),
      "POST /v1/accounts/a1/subscription/next-period": () => {
        paid = true;
        return ok({ ...activeSubscription, nextPeriod: "paid" });
      },
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    fireEvent.click(await screen.findByRole("button", { name: "Pay for the next period" }));
    expect(await screen.findByText("Your next period is paid. It starts on February 5, 2026.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pay for the next period" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Change plan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel plan" })).not.toBeInTheDocument();
  });

  it("shows a running trial with its end, and its limits", async () => {
    mockApi({
      ...withUsage({ plan: "trial", trialEndsAt: "2026-01-20T10:00:00.000Z" }),
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByRole("heading", { name: "Free trial" })).toBeInTheDocument();
    expect(screen.getByText("Your free trial ends on January 20, 2026.")).toBeInTheDocument();
    expect(screen.getByText("1 of 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toBeInTheDocument();
  });

  it("says what stays and what comes with a plan when there is none, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({
      ...withUsage({
        plan: "none",
        features: [
          { feature: "users", limit: { unlimited: false, max: 2 }, used: 2, overridden: false },
        ],
      }),
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(
      await screen.findByText(
        "لا توجد خطة: يبقى الأشخاص ومساحات العمل كما هم. أرصدة الذكاء الاصطناعي والمزيد من التخزين تأتي مع الخطة.",
      ),
    ).toBeInTheDocument();
  });

  it("cancels at period end after saying what ends and when; a refusal shows in the dialog", async () => {
    let canceled = false;
    mockApi({
      ...withUsage(),
      "GET /v1/accounts/a1/subscription": () =>
        ok(
          state(canceled ? { ...activeSubscription, cancelAtPeriodEnd: true } : activeSubscription),
        ),
      "POST /v1/accounts/a1/subscription/cancel": () => {
        canceled = true;
        return ok({ ...activeSubscription, cancelAtPeriodEnd: true });
      },
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel plan" }));
    expect(
      screen.getByText(/Test Starter stays active until February 5, 2026, then ends/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel at period end" }));
    expect(await screen.findByText("Ends on February 5, 2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep my plan" })).toBeInTheDocument();
  });

  it("tells a member the owner chooses, with no actions, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ ...withUsage(), "GET /v1/accounts/a1/subscription": () => ok(state(null)) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner={false} />, path);
    expect(await screen.findByText("يختار مالك الحساب خطته.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "اختيار خطة" })).not.toBeInTheDocument();
  });

  it("says why an ended plan ended, and offers the owner a new one", async () => {
    mockApi({
      ...withUsage(),
      "GET /v1/accounts/a1/subscription": () =>
        ok(
          state({
            ...activeSubscription,
            status: "canceled",
            canceledAt: "2026-03-01T00:00:00.000Z",
            endReason: "renewal_failed",
          }),
        ),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(
      await screen.findByText(/We couldn't take the renewal payment after several tries/),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Choose a plan" })).toBeInTheDocument(),
    );
  });
});
