import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount, meUsage } from "@/test/me-fixtures";
import { mockApi, renderWithRouter } from "@/test/render";
import { isGoLivePage, MarketingBanner, shellSaysGoLive } from "./marketing-banner";

const NOTICE = "Connecting accounts and posting need a plan that includes marketing.";
const noMarketing = (extra: object = {}) => meAccount({ usage: meUsage({ includesMarketing: false }), ...extra });
const noPlan = (extra: object = {}) =>
  meAccount({ plan: "none", usage: meUsage({ plan: "none", includesMarketing: false }), ...extra });

describe("MarketingBanner", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("with no plan: Choose a plan for the owner, Ask the owner for anyone else", async () => {
    const { unmount } = await renderWithRouter(<MarketingBanner account={noPlan()} />, "/");
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
    unmount();
    mockApi({ "POST /v1/accounts/a1/plan-request": () => ({ status: 204 }) });
    await renderWithRouter(<MarketingBanner account={noPlan({ role: "member" })} />, "/");
    fireEvent.click(await screen.findByRole("button", { name: "Ask the owner" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Done. We emailed the owner.");
  });

  it("on a plan without marketing: Change plan for the owner; anyone else is told the owner chooses", async () => {
    const { unmount } = await renderWithRouter(<MarketingBanner account={noMarketing()} />, "/");
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Change plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
    unmount();
    await renderWithRouter(<MarketingBanner account={noMarketing({ role: "member" })} />, "/");
    expect(await screen.findByText("The account's owner chooses the plan.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button", { name: "Ask the owner" })).toBeNull();
  });

  it("shows nothing when the account may go live", async () => {
    const { container } = await renderWithRouter(<MarketingBanner account={meAccount()} />, "/");
    expect(container).toBeEmptyDOMElement();
  });

  it("belongs only to the pages where the account goes live on social", () => {
    for (const path of ["/w/w1/channels", "/w/w1/calendar"]) expect(isGoLivePage(path)).toBe(true);
    for (const path of ["/w/w1/campaigns", "/w/w1/campaigns/c1/plan", "/w/w1/team", "/w/w1/chat", "/w/w1/site", "/accounts/a1/billing"])
      expect(isGoLivePage(path)).toBe(false);
    // The calendar places it itself, beside the posts it counts.
    expect(shellSaysGoLive("/w/w1/channels")).toBe(true);
    expect(shellSaysGoLive("/w/w1/calendar")).toBe(false);
  });
});
