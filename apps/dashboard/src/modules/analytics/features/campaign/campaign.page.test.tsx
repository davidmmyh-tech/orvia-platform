import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { campaignDetail } from "../../shared/analytics-fixtures";
import { CampaignAnalyticsPage } from "./campaign.page";

const url = "/v1/workspaces/w1/analytics/campaigns/c1";
const page = () => renderWithRouter(<CampaignAnalyticsPage workspaceId="w1" campaignId="c1" />, "/w/w1/analytics/campaigns/c1");

describe("CampaignAnalyticsPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the logo loader while the campaign is on its way", async () => {
    mockApi({ [`GET ${url}`]: () => new Promise(() => {}) });
    await page();
    expect(await screen.findByRole("status")).toBeInTheDocument();
  });

  it("a campaign that is gone says so, with the way back", async () => {
    mockApi({ [`GET ${url}`]: () => apiError(404, "not_found") });
    await page();
    expect(await screen.findByText("This campaign is no longer here.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All campaigns" })).toHaveAttribute("href", "/w/w1/analytics?tab=campaigns");
  });

  it("says why when it does not load, and reads again", async () => {
    let fail = true;
    mockApi({ [`GET ${url}`]: () => (fail ? apiError(403, "forbidden") : ok(campaignDetail())) });
    await page();
    expect(await screen.findByText(/This did not load\./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Winter launch" })).toBeInTheDocument();
  });

  it("with no post out yet, says so and leads to the calendar, with no numbers", async () => {
    mockApi({ [`GET ${url}`]: () => ok(campaignDetail({ posts: [], channels: [], days: [] })) });
    await page();
    expect(await screen.findByText("None of this campaign's posts has gone out yet, so there are no numbers.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open calendar" })).toHaveAttribute("href", "/w/w1/calendar");
    expect(screen.queryByRole("group", { name: "Reach" })).not.toBeInTheDocument();
  });

  it("the campaign: its numbers, by day, by channel, and its posts ranked, each opening its page", async () => {
    mockApi({ [`GET ${url}`]: () => ok(campaignDetail()) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "Winter launch" })).toBeInTheDocument();
    expect(screen.getByText("2 of 6 published")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Reach" })).getByText("1.2K")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "The campaign's posts together, day by day: the numbers" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "By channel" })).getByRole("rowheader")).toHaveTextContent("Instagram");
    const posts = within(screen.getByRole("region", { name: "Its posts" })).getAllByRole("link");
    expect(posts.map((link) => link.getAttribute("href"))).toEqual(["/w/w1/analytics/posts/cp1", "/w/w1/analytics/posts/cp2"]);
  });
});
