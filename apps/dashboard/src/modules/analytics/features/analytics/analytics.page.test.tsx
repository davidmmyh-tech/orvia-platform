import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { audience, campaigns, oneChannel, overview, patterns, post, postsPage } from "../../shared/analytics-fixtures";
import type { AnalyticsSearch } from "../../shared/analytics-search";
import { AnalyticsPage } from "./analytics.page";

const base = "/v1/workspaces/w1/analytics";
const onSearch = vi.fn();
const page = (search: AnalyticsSearch = {}, canManage = true) => renderWithRouter(<AnalyticsPage workspaceId="w1" canManage={canManage} search={search} onSearch={onSearch} />, "/w/w1/analytics");
const tile = (name: string) => screen.getByRole("group", { name });
const filled = (extra: Parameters<typeof mockApi>[0] = {}) => mockApi({ [`GET ${base}/overview`]: () => ok(overview()), [`GET ${base}/patterns`]: () => ok(patterns()), ...extra });
const queryOf = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);

describe("AnalyticsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    onSearch.mockReset();
  });

  it("shows the logo loader while the first answer is on its way", async () => {
    mockApi({ [`GET ${base}/overview`]: () => new Promise(() => {}) });
    await page();
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("says why when it does not load, and reads again", async () => {
    let fail = true;
    filled({ [`GET ${base}/overview`]: () => (fail ? apiError(403, "forbidden") : ok(overview())) });
    await page();
    expect(await screen.findByText(/This did not load\./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("tab", { name: "Overview" })).toBeInTheDocument();
  });

  it("with no channel connected, says so and leads to Channels", async () => {
    mockApi({ [`GET ${base}/overview`]: () => ok(overview({ channels: [] })) });
    const { router } = await page();
    expect(await screen.findByRole("heading", { level: 2, name: "No channel is connected yet" })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Open channels" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/w/w1/channels"));
  });

  it("says publishing is not open instead of failing", async () => {
    mockApi({ [`GET ${base}/overview`]: () => apiError(403, "social_closed") });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "Analytics" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.queryByText(/This did not load/)).not.toBeInTheDocument();
  });

  it("the overview: each number with how it moved, a dash for what a channel does not give, the charts' numbers as tables, the channels, the patterns and the best posts", async () => {
    const requests = filled();
    await page({ period: "7d" });
    expect(await screen.findByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    expect(queryOf(requests.find((request) => request.url.includes("/overview"))!)).toEqual({ period: "7d" });

    expect(within(tile("Reach")).getByText("1.2K")).toBeInTheDocument();
    expect(within(tile("Reach")).getByText("+20% against the 7 days before")).toBeInTheDocument();
    expect(within(tile("Engagement rate")).getByText("8.5%")).toBeInTheDocument();
    expect(within(tile("Followers")).getByText("Nothing earlier to compare with")).toBeInTheDocument();
    // Not given is never a 0.
    expect(within(tile("Views")).getByText("Not given by this channel")).toBeInTheDocument();
    expect(within(tile("Views")).queryByText("0")).not.toBeInTheDocument();
    expect(within(tile("Impressions")).getByText("Without LinkedIn, which do not give it")).toBeInTheDocument();

    const followers = screen.getByRole("table", { name: "Followers: the numbers" });
    expect(within(followers).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Day", "Instagram", "LinkedIn"]);
    expect(within(followers).getAllByRole("row")[1]).toHaveTextContent("Dec 64,100Not given");
    expect(screen.getByRole("table", { name: "Engagements by day: the numbers" })).toBeInTheDocument();

    const side = within(screen.getByRole("region", { name: "Channels side by side" }));
    expect(side.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Instagram", "LinkedIn"]);

    const times = await screen.findByRole("table", { name: "When your posts do best" });
    expect(within(times).getAllByRole("rowheader")).toHaveLength(7);
    expect(within(times).getByText("posts: 4, engagement rate: 12%")).toBeInTheDocument();
    // The person's own time is what the API is asked for.
    expect(queryOf(requests.find((request) => request.url.includes("/patterns"))!)).toEqual({ period: "7d", utcOffsetMinutes: String(-new Date().getTimezoneOffset()) });
    const kinds = within(screen.getByRole("region", { name: "What kind of post does best" }));
    expect(kinds.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Picture", "Video"]);

    const best = within(screen.getByRole("region", { name: "Best posts" }));
    expect(best.getByRole("link", { name: /Canvas totes are back in stock/ })).toHaveAttribute("href", "/w/w1/analytics/posts/cp1");
    // Its picture comes from our own storage, never from the channel.
    expect(best.getByRole("link").querySelector("img")!.getAttribute("src")).toMatch(/\/v1\/workspaces\/w1\/files\/f1\//);
  });

  it("a period of one day shows today's readings in place of the charts by day", async () => {
    filled({
      [`GET ${base}/overview`]: () =>
        ok(overview({ range: { from: "2026-12-07", to: "2026-12-07", previousFrom: "2026-12-06", previousTo: "2026-12-06", days: 1 }, readings: [{ channel: "instagram", at: "2026-12-07T08:00:00.000Z", followers: 4130, reach: 90, impressions: 200, views: null, likes: 4, comments: 1, shares: 0, saves: 0, clicks: 0, engagements: 5, engagementRate: 0.05, rateBase: "reach" }] })),
    });
    await page({ period: "today" });
    expect(await screen.findByRole("region", { name: /Engagements today/ })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Followers" })).not.toBeInTheDocument();
    expect(within(tile("Reach")).getByText("+20% against the day before")).toBeInTheDocument();
  });

  it("too few posts for the best times says how many it takes", async () => {
    filled({ [`GET ${base}/patterns`]: () => ok(patterns({ posts: 3, times: [], kinds: [] })) });
    await page();
    expect(await screen.findByText("Shown once the period holds 10 posts. It holds 3. Try a longer period.")).toBeInTheDocument();
  });

  it("the patterns failing leaves the numbers standing, with their own way to try again", async () => {
    filled({ [`GET ${base}/patterns`]: () => apiError(403, "forbidden") });
    await page();
    expect(await screen.findByText(/This did not load\./)).toBeInTheDocument();
    expect(tile("Reach")).toBeInTheDocument();
  });

  it("choosing a tab, a period or a channel goes to the address", async () => {
    filled();
    await page({ tab: "posts", period: "7d" });
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Campaigns" }), { button: 0 });
    expect(onSearch).toHaveBeenLastCalledWith({ tab: "campaigns", period: "7d" });

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Period" }), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("option", { name: "Last 90 days" }), { key: "Enter" });
    expect(onSearch).toHaveBeenLastCalledWith({ tab: "posts", period: "90d", from: undefined, to: undefined });

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Channel" }), { key: "ArrowDown" });
    // Only connected channels are offered.
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["All channels", "Instagram", "LinkedIn"]);
    fireEvent.keyDown(screen.getByRole("option", { name: "LinkedIn" }), { key: "Enter" });
    expect(onSearch).toHaveBeenLastCalledWith({ tab: "posts", period: "7d", channel: "linkedin" });
  });

  it("choosing days shows two day fields, asks nothing until both are there, and a range the API refuses says why under them", async () => {
    filled({ [`GET ${base}/overview`]: (request) => (new URL(request.url).searchParams.has("from") ? apiError(400, "analytics_range") : ok(overview())) });
    const first = await page();
    fireEvent.keyDown(await screen.findByRole("combobox", { name: "Period" }), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("option", { name: "Choose days" }), { key: "Enter" });
    expect(await screen.findByText("From")).toBeInTheDocument();
    expect(screen.getByText("To")).toBeInTheDocument();
    expect(onSearch).not.toHaveBeenCalled();
    first.unmount();

    await page({ from: "2024-01-01", to: "2026-12-07" });
    expect(await screen.findByText(/days/i, { selector: "#analytics-to-error" })).toBeInTheDocument();
    // The controls stay, the numbers of a range that was refused do not.
    expect(screen.getByRole("combobox", { name: "Period" })).toHaveTextContent("Choose days");
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("the owner asks for a refresh; until it can be asked again the button is off and says when", async () => {
    let refreshAt: string | null = null;
    const requests = filled({
      [`GET ${base}/overview`]: () => ok(overview({ refreshAt })),
      [`POST ${base}/refresh`]: () => {
        refreshAt = "2026-12-07T08:15:00.000Z";
        return ok({ refreshAt });
      },
    });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Refresh" }));
    expect(await screen.findByText(/Your numbers are being read\. You can ask again at/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeDisabled();
    expect(requests.filter((request) => request.method === "POST")).toHaveLength(1);
  });

  it("a refresh the API refuses says why", async () => {
    filled({ [`POST ${base}/refresh`]: () => apiError(429, "analytics_refreshed_recently") });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(document.querySelector("[role=status] .text-error")?.textContent).toBeTruthy());
    expect(screen.getByRole("button", { name: "Refresh" })).toBeEnabled();
  });

  it("a member reads and cannot ask for a refresh or for a history again", async () => {
    filled({ [`GET ${base}/overview`]: () => ok(oneChannel({ historyState: "failed" })) });
    await page({}, false);
    expect(await screen.findByText(/The past posts of Instagram could not be brought in\..*The owner or an admin of this account can try again\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Refresh|Try again/ })).not.toBeInTheDocument();
  });

  it("says what each channel is waiting for: a history coming in, one that failed (asked again by the owner), an account to reconnect", async () => {
    let state: "failed" | "waiting" = "failed";
    const requests = filled({
      [`GET ${base}/overview`]: () => ok(oneChannel({ historyState: state })),
      [`POST ${base}/channels/instagram/import`]: () => {
        state = "waiting";
        return { status: 204 };
      },
    });
    const first = await page();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("The past posts of Instagram are still coming in. What is here so far is shown.")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "POST" && request.url.endsWith("/channels/instagram/import"))).toBe(true);
    first.unmount();

    filled({ [`GET ${base}/overview`]: () => ok(oneChannel({ state: "reconnect_needed" })) });
    await page();
    expect(await screen.findByText(/Instagram needs to be connected again/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open channels" })).toHaveAttribute("href", "/w/w1/channels");
  });

  it("the posts: sorted by the API on the column chosen, narrowed to a campaign, more on request", async () => {
    const asked: Record<string, string>[] = [];
    filled({
      [`GET ${base}/campaigns`]: () => ok(campaigns()),
      [`GET ${base}/posts`]: (request) => {
        const query = queryOf(request);
        asked.push(query);
        if (query.campaignId) return ok(postsPage([]));
        return query.cursor ? ok(postsPage([post({ id: "cp2", text: "Behind the stitching", campaignTitle: null, postId: null })], null, 2)) : ok(postsPage([post()], "next", 2));
      },
    });
    await page({ tab: "posts", channel: "instagram" });
    const table = await screen.findByRole("table", { name: "Posts" });
    expect(await within(table).findByRole("link", { name: /Canvas totes are back in stock/ })).toHaveAttribute("href", "/w/w1/analytics/posts/cp1");
    expect(asked[0]).toEqual({ channel: "instagram", sort: "published", order: "desc" });
    expect(screen.getByText("1 of 2 posts")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await within(table).findByText("Behind the stitching")).toBeInTheDocument();
    expect(asked.at(-1)).toMatchObject({ cursor: "next" });
    // A post made outside Orvistra has no campaign.
    expect(within(table).getByText("Not from Orvistra")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();

    fireEvent.click(within(table).getByRole("button", { name: /Reach/ }));
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ sort: "reach", order: "desc" }));
    fireEvent.click(within(table).getByRole("button", { name: /Reach/ }));
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ sort: "reach", order: "asc" }));
    expect(within(table).getByRole("columnheader", { name: /Reach/ })).toHaveAttribute("aria-sort", "ascending");

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Campaign" }), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("option", { name: "Winter launch" }), { key: "Enter" });
    expect(await screen.findByText("No post of this campaign was published in this period")).toBeInTheDocument();
    expect(asked.at(-1)).toMatchObject({ campaignId: "c1" });
    fireEvent.click(screen.getByRole("button", { name: "See all posts" }));
    expect(await within(table).findByText("Canvas totes are back in stock")).toBeInTheDocument();
  });

  it("the posts: none in the period says what to try; a failure says why", async () => {
    let fail = false;
    filled({ [`GET ${base}/campaigns`]: () => ok(campaigns([])), [`GET ${base}/posts`]: () => (fail ? apiError(403, "forbidden") : ok(postsPage([]))) });
    const first = await page({ tab: "posts" });
    expect(await screen.findByText("No post was published in this period")).toBeInTheDocument();
    expect(screen.getByText("Choose a longer period, or another channel.")).toBeInTheDocument();
    first.unmount();
    fail = true;
    await page({ tab: "posts" });
    expect(await screen.findByText(/This did not load\./)).toBeInTheDocument();
    expect(screen.queryByText("No post was published in this period")).not.toBeInTheDocument();
  });

  it("the audience: one channel's followers as shares, in the reader's words; a channel with nothing says which reason", async () => {
    const asked: string[] = [];
    filled({
      [`GET ${base}/audience`]: (request) => {
        const channel = queryOf(request).channel!;
        asked.push(channel);
        return ok(channel === "linkedin" ? audience({ channel: "linkedin", state: "not_given", readOn: null, kinds: [] }) : audience());
      },
    });
    await page({ tab: "audience" });
    const gender = within(await screen.findByRole("region", { name: "Gender" }));
    expect(gender.getByText("Women")).toBeInTheDocument();
    expect(gender.getByText("62%")).toBeInTheDocument();
    expect(gender.getByRole("progressbar", { name: "Women" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Countries" })).getByText("Egypt")).toBeInTheDocument();
    expect(screen.getByText(/Read on December 5, 2026/)).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Audience of" }), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("option", { name: "LinkedIn" }), { key: "Enter" });
    expect(await screen.findByText("LinkedIn gives no audience for this kind of account.")).toBeInTheDocument();
    expect(asked).toEqual(["instagram", "linkedin"]);
  });

  it("the audience: not read yet, and a failure with its way back", async () => {
    let fail = false;
    filled({ [`GET ${base}/audience`]: () => (fail ? apiError(403, "forbidden") : ok(audience({ state: "not_read", readOn: null, kinds: [] }))) });
    const first = await page({ tab: "audience", channel: "instagram" });
    expect(await screen.findByText(/The audience of Instagram has not been read yet/)).toBeInTheDocument();
    first.unmount();
    fail = true;
    await page({ tab: "audience" });
    expect(await screen.findByText(/This did not load\./)).toBeInTheDocument();
  });

  it("the campaigns: each with its posts and numbers, opening its page; none yet says what brings one", async () => {
    let list = campaigns();
    filled({ [`GET ${base}/campaigns`]: () => ok(list) });
    const first = await page({ tab: "campaigns" });
    const table = await screen.findByRole("table", { name: "Campaigns" });
    expect(await within(table).findByRole("link", { name: "Winter launch" })).toHaveAttribute("href", "/w/w1/analytics/campaigns/c1");
    expect(within(table).getByText("2 of 6 published")).toBeInTheDocument();
    first.unmount();
    list = campaigns([]);
    await page({ tab: "campaigns" });
    expect(await screen.findByText("No campaign has posts yet")).toBeInTheDocument();
  });
});
