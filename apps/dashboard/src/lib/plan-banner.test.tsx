import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount } from "@/test/me-fixtures";
import { apiError, mockApi, renderWithRouter } from "@/test/render";
import { PlanBanner } from "./plan-banner";
import type { Me } from "./session";

const account = (extra: Partial<Me["accounts"][number]> = {}) =>
  meAccount({ plan: "trial", trialEndsAt: "2026-01-20T10:00:00.000Z", ...extra });

const now = new Date("2026-01-18T10:00:00.000Z");

describe("PlanBanner", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the trial's end in its last 3 days, with Choose a plan for the owner", async () => {
    await renderWithRouter(<PlanBanner account={account()} now={now} />, "/");
    expect(
      await screen.findByText("Your free trial ends on January 20, 2026."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute(
      "href",
      "/accounts/a1/billing/plans",
    );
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

  const ended = (extra: Partial<Me["accounts"][number]> = {}) =>
    account({ plan: "none", trialEndsAt: null, planEnded: "trial", ...extra });

  it("with no plan says what ended and what still works, with Choose a plan for the owner", async () => {
    const { unmount } = await renderWithRouter(<PlanBanner account={ended()} now={now} />, "/");
    expect(
      await screen.findByText(
        "Your free trial has ended. You can still open and edit everything. Your team's new work and new files wait for a plan.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toBeInTheDocument();
    unmount();
    await renderWithRouter(
      <>
        <PlanBanner account={ended({ planEnded: "subscription" })} now={now} />
        <PlanBanner account={ended({ planEnded: null })} now={now} />
      </>,
      "/",
    );
    expect(await screen.findByText(/^Your plan has ended\./)).toBeInTheDocument();
    expect(screen.getByText(/^This account has no plan yet\./)).toBeInTheDocument();
  });

  it("lets anyone else ask the owner, once; asked already today counts as done", async () => {
    const requests = mockApi({ "POST /v1/accounts/a1/plan-request": () => ({ status: 204 }) });
    const { unmount } = await renderWithRouter(
      <PlanBanner account={ended({ role: "member" })} now={now} />,
      "/",
    );
    expect(screen.queryByRole("link", { name: "Choose a plan" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Ask the owner" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Done. We emailed the owner.");
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
    unmount();
    mockApi({ "POST /v1/accounts/a1/plan-request": () => apiError(429, "rate_limited") });
    await renderWithRouter(<PlanBanner account={ended({ role: "admin" })} now={now} />, "/");
    fireEvent.click(await screen.findByRole("button", { name: "Ask the owner" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "You already asked the owner today.",
    );
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<PlanBanner account={ended({ role: "member" })} now={now} />, "/");
    expect(await screen.findByText(/^الفترة التجريبية المجانية بتاعتك انتهت\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "اطلب من مالك الحساب" })).toBeInTheDocument();
  });
});
