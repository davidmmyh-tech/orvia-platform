import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount, meUsage } from "@/test/me-fixtures";
import { apiError, mockApi, renderWithRouter } from "@/test/render";
import { canWork } from "./limits";
import { isWorkPage, PlanEnded } from "./plan-ended";

const ended = (extra: Parameters<typeof meAccount>[0] = {}) =>
  meAccount({ plan: "none", planEnded: "trial", usage: meUsage({ plan: "none" }), ...extra });

describe("PlanEnded", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("tells the owner the trial ended, what the team has, and the way to the plans", async () => {
    await renderWithRouter(<PlanEnded account={ended()} />, "/");
    expect(
      await screen.findByRole("heading", { name: "Your trial has ended" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "People" })).toHaveTextContent("2");
    expect(screen.getByRole("group", { name: "Workspaces" })).toHaveTextContent("1");
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute(
      "href",
      "/accounts/a1/billing/plans",
    );
  });

  it("says a paid plan ended, or that there never was one", async () => {
    const { unmount } = await renderWithRouter(
      <PlanEnded account={ended({ planEnded: "subscription" })} />,
      "/",
    );
    expect(await screen.findByRole("heading", { name: "Your plan has ended" })).toBeInTheDocument();
    unmount();
    await renderWithRouter(<PlanEnded account={ended({ planEnded: null })} />, "/");
    expect(
      await screen.findByRole("heading", { name: "Choose a plan to start" }),
    ).toBeInTheDocument();
  });

  it("lets anyone else ask the owner, once", async () => {
    const requests = mockApi({ "POST /v1/accounts/a1/plan-request": () => ({ status: 204 }) });
    await renderWithRouter(<PlanEnded account={ended({ role: "member" })} />, "/");
    expect(screen.queryByRole("link", { name: "Choose a plan" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Ask the owner" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Done. We emailed the owner.");
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
  });

  it("asked already today counts as done", async () => {
    mockApi({ "POST /v1/accounts/a1/plan-request": () => apiError(429, "rate_limited") });
    await renderWithRouter(<PlanEnded account={ended({ role: "admin" })} />, "/");
    fireEvent.click(await screen.findByRole("button", { name: "Ask the owner" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "You already asked the owner today.",
    );
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await renderWithRouter(<PlanEnded account={ended({ role: "member" })} />, "/");
    expect(
      await screen.findByRole("heading", { name: "انتهت فترتك التجريبية" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "اطلب من المالك" })).toBeInTheDocument();
  });
});

describe("isWorkPage and canWork", () => {
  it("work pages are home, a workspace and approvals; billing and settings stay open", () => {
    expect(["/", "/w/w1", "/approvals"].every(isWorkPage)).toBe(true);
    expect(
      ["/accounts/a1/billing", "/accounts/a1/members", "/settings/profile"].some(isWorkPage),
    ).toBe(false);
  });

  it("an account with no plan cannot work", () => {
    expect(canWork(meAccount())).toBe(true);
    expect(canWork(ended())).toBe(false);
  });
});
