import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { meAccount, meUsage } from "@/test/me-fixtures";
import { renderWithRouter } from "@/test/render";
import { isMarketingPage, MarketingBanner } from "./marketing-banner";

const noMarketing = (extra: object = {}) => meAccount({ usage: meUsage({ includesMarketing: false }), ...extra });

describe("MarketingBanner", () => {
  it("tells an account whose plan leaves marketing out, with Choose a plan for the owner", async () => {
    await renderWithRouter(<MarketingBanner account={noMarketing()} />, "/");
    expect(await screen.findByText(/Your plan doesn't include the marketing team/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
  });

  it("gives a member no way to choose, and shows nothing with marketing or with no plan", async () => {
    const { unmount } = await renderWithRouter(<MarketingBanner account={noMarketing({ role: "member" })} />, "/");
    expect(await screen.findByText(/Your plan doesn't include the marketing team/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Choose a plan" })).toBeNull();
    unmount();
    const { container } = await renderWithRouter(
      <>
        <MarketingBanner account={meAccount()} />
        <MarketingBanner account={meAccount({ plan: "none", usage: meUsage({ plan: "none", includesMarketing: false }) })} />
      </>,
      "/",
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("belongs to the marketing pages only", () => {
    for (const path of ["/w/w1/campaigns", "/w/w1/campaigns/c1/plan", "/w/w1/team", "/w/w1/channels", "/w/w1/calendar"]) expect(isMarketingPage(path)).toBe(true);
    for (const path of ["/w/w1/site", "/w/w1/catalog/products", "/accounts/a1/billing"]) expect(isMarketingPage(path)).toBe(false);
  });
});
