import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { activeSubscription, lines, renewal, state, usage } from "../../shared/billing.fixtures";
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

  it("shows a plan our team gave as a gift, with no price and never as paid", async () => {
    const given = { ...activeSubscription, simulated: false, currentPeriod: { ...activeSubscription.currentPeriod, amount: 0, given: true } };
    mockApi({ ...withUsage(), "GET /v1/accounts/a1/subscription": () => ok(state(given)), "GET /v1/accounts/a1/lines": () => ok(lines(true, { renewal: renewal() })) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByText("On us: a gift from Orvistra")).toBeInTheDocument();
    expect(screen.getByText("Yours until February 5, 2026, with nothing to pay before then")).toBeInTheDocument();
    expect(screen.queryByText(/^Paid until/)).not.toBeInTheDocument();
    // What keeping it costs is still said.
    expect(await screen.findByText(/^EGP\s448$/)).toBeInTheDocument();
  });

  it("shows the plan, its price, until when it is paid, usage against limits and the test label", async () => {
    mockApi({ ...withUsage(), "GET /v1/accounts/a1/subscription": () => ok(state()), "GET /v1/accounts/a1/lines": () => ok(lines(true, { renewal: renewal() })) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByRole("heading", { name: "Test Starter" })).toBeInTheDocument();
    // Three parts, in this order.
    expect(screen.getAllByRole("heading", { level: 2 }).slice(0, 3).map((heading) => heading.textContent)).toEqual(["Your plan", "Next payment", "Usage"]);
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Test")).toBeInTheDocument();
    expect(screen.getByText("Paid until February 5, 2026")).toBeInTheDocument();
    // The next payment, what it is for and its total; calm while it is far, and payable all the same.
    expect(screen.getByRole("heading", { name: "By February 5, 2026" })).toBeInTheDocument();
    expect(await screen.findByText(/^EGP\s448$/)).toBeInTheDocument();
    expect(screen.getByText(/^Nothing renews by itself, and there is nothing to do yet/)).toBeInTheDocument();
    expect(screen.queryByText(/pay for the next period before February 5, 2026/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pay for the next period" })).toBeInTheDocument();
    expect(await screen.findByText("2 of 3")).toBeInTheDocument();
    // The AI credits limit, and this month's credits.
    expect(screen.getAllByText("Unlimited")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Change plan" })).toBeInTheDocument();
  });

  it("warns to pay in the last days, as the API says when, and names what will be locked", async () => {
    const [first, second] = renewal().workspaces;
    mockApi({
      ...withUsage(),
      "GET /v1/accounts/a1/subscription": () => ok(state(activeSubscription, { endsSoon: true })),
      "GET /v1/accounts/a1/lines": () => ok(lines(true, { renewal: renewal({ workspaces: [first, { ...second, keep: false, stays: false }] }) })),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByText(/pay for the next period before February 5, 2026/)).toBeInTheDocument();
    expect(await screen.findByText("Locked on February 5, 2026, nothing deleted: Second shop")).toBeInTheDocument();
    expect(screen.queryByText(/there is nothing to do yet/)).not.toBeInTheDocument();
  });

  it("reminds the owner of the plan they chose and left, at today's price, until they put it away", async () => {
    const chosen = { packageKey: "starter", name: { en: "Test starter", ar: "اختبار starter" }, period: "month_12", workspaces: 1, websites: 0, creditBlocks: 2, total: 402_100, currency: "EGP" };
    const requests = mockApi({
      ...withUsage({ plan: "none" }),
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
      "GET /v1/accounts/a1/chosen-plan": () => ok({ chosen }),
      "DELETE /v1/accounts/a1/chosen-plan": () => ({ status: 204 }),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByRole("heading", { name: "Finish your plan" })).toBeInTheDocument();
    expect(screen.getByText(/^You chose Test starter for 12 months and haven't paid yet\. It comes to EGP\s4,021 today\.$/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/accounts/a1/billing/customize?plan=starter&period=month_12&workspaces=1&blocks=2");
    fireEvent.click(screen.getByRole("button", { name: "I don't want it" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Finish your plan" })).not.toBeInTheDocument());
    expect(requests.some((r) => r.method === "DELETE")).toBe(true);
  });

  it("asks nothing of a chosen plan for someone who is not the owner", async () => {
    const requests = mockApi({ ...withUsage({ plan: "none" }), "GET /v1/accounts/a1/subscription": () => ok(state(null)) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner={false} />, path);
    await screen.findByRole("heading", { name: "Free" });
    expect(requests.some((r) => r.url.endsWith("/chosen-plan"))).toBe(false);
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

  it("shows the free account as Free, what going live needs, its limits and its credits that don't expire", async () => {
    mockApi({
      ...withUsage({
        plan: "none",
        includesMarketing: false,
        credits: { unlimited: false, allowance: null, monthly: 0, packs: 200, nextResetAt: null },
      }),
      "GET /v1/accounts/a1/subscription": () => ok(state(null)),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByRole("heading", { name: "Free" })).toBeInTheDocument();
    expect(screen.getByText(/^Everything works on the free account/)).toBeInTheDocument();
    expect(screen.getByText("1 of 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toBeInTheDocument();
    // No monthly credits with no plan: only the balance that never expires, the free credits in it.
    expect(screen.queryByText("AI credits this month")).not.toBeInTheDocument();
    expect(screen.getByText("AI credits that don't expire")).toBeInTheDocument();
    expect(screen.getByText("200")).toBeInTheDocument();
    expect(screen.getByText("From your free credits, packs and gifts. Your team works from them.")).toBeInTheDocument();
  });

  it("after a paid plan ended says there is no plan and how to go live again", async () => {
    mockApi({ ...withUsage({ plan: "none" }), "GET /v1/accounts/a1/subscription": () => ok(state(null)) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner planEnded />, path);
    expect(await screen.findByRole("heading", { name: "No plan" })).toBeInTheDocument();
    expect(screen.getByText("Choose a plan to go live again: publish your store, connect accounts and post.")).toBeInTheDocument();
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
        "مفيش باقة: الأشخاص ومساحات العمل هيفضلوا زي ما هم. رصيد الذكاء الاصطناعي الشهري ومساحة التخزين الزيادة بييجوا مع الباقة.",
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
    expect(await screen.findByText("مالك الحساب هو اللي بيختار الباقة.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "اختار باقة" })).not.toBeInTheDocument();
  });

  it("leads the owner back to a first payment still waiting on its provider's page", async () => {
    const waiting = {
      ...activeSubscription,
      status: "pending_payment",
      currentPeriod: null,
      simulated: false,
      checkoutUrl: "https://pay.example.test/c/1",
    };
    mockApi({ ...withUsage(), "GET /v1/accounts/a1/subscription": () => ok(state(waiting)) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    expect(await screen.findByText("We're waiting for the payment to be confirmed.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue paying" })).toHaveAttribute(
      "href",
      "https://pay.example.test/c/1",
    );
  });

  it("cancels a first payment still waiting after saying nothing is charged, then shows the plan ended", async () => {
    const waiting = { ...activeSubscription, status: "pending_payment", currentPeriod: null, simulated: false, checkoutUrl: "https://pay.example.test/c/1" };
    const ended = { ...waiting, status: "canceled", checkoutUrl: null, canceledAt: "2026-01-05T10:00:00.000Z", endReason: "payment_failed" };
    let current: object = waiting;
    const requests = mockApi({
      ...withUsage(),
      "GET /v1/accounts/a1/subscription": () => ok(state(current)),
      "POST /v1/accounts/a1/subscription/cancel-payment": () => {
        current = ended;
        return ok(ended);
      },
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel this payment" }));
    expect(screen.getByText(/The payment page closes and nothing is charged/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel payment" }));
    expect(await screen.findByText(/Its first payment wasn't completed\./)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests.some((r) => r.method === "POST" && r.url.endsWith("/subscription/cancel-payment"))).toBe(true);
  });

  it("keeps the dialog open with the reason when the payment cannot be given up on, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const waiting = { ...activeSubscription, status: "pending_payment", currentPeriod: null, simulated: false, checkoutUrl: "https://pay.example.test/c/1" };
    mockApi({
      ...withUsage(),
      "GET /v1/accounts/a1/subscription": () => ok(state(waiting)),
      "POST /v1/accounts/a1/subscription/cancel-payment": () => apiError(503, "payments_unavailable"),
    });
    await renderWithRouter(<BillingPage accountId="a1" isOwner />, path);
    fireEvent.click(await screen.findByRole("button", { name: "الغي الدفعة دي" }));
    fireEvent.click(screen.getByRole("button", { name: "الغي الدفعة" }));
    expect(await screen.findByText("الدفع مش متاح دلوقتي. جرّب تاني بعدين.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    window.localStorage.clear();
  });

  it("gives a member no payment page for a first payment still waiting", async () => {
    const waiting = { ...activeSubscription, status: "pending_payment", currentPeriod: null, checkoutUrl: "https://pay.example.test/c/1" };
    mockApi({ ...withUsage(), "GET /v1/accounts/a1/subscription": () => ok(state(waiting)) });
    await renderWithRouter(<BillingPage accountId="a1" isOwner={false} />, path);
    expect(await screen.findByText("We're waiting for the payment to be confirmed.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Continue paying" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel this payment" })).not.toBeInTheDocument();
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
    await renderWithRouter(<BillingPage accountId="a1" isOwner planEnded />, path);
    expect(
      await screen.findByText(/We couldn't take the renewal payment after several tries/),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Choose a plan" })).toBeInTheDocument(),
    );
  });
});
