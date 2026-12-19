import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { comments, post, postDetail } from "../../shared/analytics-fixtures";
import { PostPage } from "./post.page";

const base = "/v1/workspaces/w1/analytics/posts/cp1";
const page = () => renderWithRouter(<PostPage workspaceId="w1" channelPostId="cp1" />, "/w/w1/analytics/posts/cp1");
const tile = (name: string) => screen.getByRole("group", { name });

describe("PostPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the logo loader while the post is on its way", async () => {
    mockApi({ [`GET ${base}`]: () => new Promise(() => {}) });
    await page();
    expect(await screen.findByRole("status")).toBeInTheDocument();
  });

  it("a post that is gone says so, with the way back to the posts", async () => {
    mockApi({ [`GET ${base}`]: () => apiError(404, "not_found") });
    await page();
    expect(await screen.findByText("This post is no longer here. Its channel may have been disconnected.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All posts" })).toHaveAttribute("href", "/w/w1/analytics?tab=posts");
  });

  it("says why when it does not load, and reads again", async () => {
    let fail = true;
    mockApi({ [`GET ${base}`]: () => (fail ? apiError(403, "forbidden") : ok(postDetail())), [`GET ${base}/comments`]: () => ok(comments()) });
    await page();
    expect(await screen.findByText(/This did not load\./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Post on Instagram" })).toBeInTheDocument();
  });

  it("the post: its picture from our storage, its words, its link, its numbers against its channel's usual, how it grew, its comments", async () => {
    mockApi({ [`GET ${base}`]: () => ok(postDetail()), [`GET ${base}/comments`]: () => ok(comments()) });
    const { container } = await page();
    expect(await screen.findByRole("heading", { level: 1, name: "Post on Instagram" })).toBeInTheDocument();
    expect(screen.getByText("Canvas totes are back in stock")).toBeInTheDocument();
    expect(screen.getByText("Published by your team")).toBeInTheDocument();
    expect(screen.getByText("Winter launch")).toBeInTheDocument();
    const open = screen.getByRole("link", { name: "Open on Instagram" });
    expect(open).toHaveAttribute("href", "https://social.example.test/p/1");
    expect(open).toHaveAttribute("rel", "noreferrer");
    // The only picture on the page is ours: nothing is loaded from the channel.
    const pictures = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));
    expect(pictures).toHaveLength(1);
    expect(pictures[0]).toMatch(/\/v1\/workspaces\/w1\/files\/f1\//);

    expect(within(tile("Reach")).getByText("20% above this channel's usual")).toBeInTheDocument();
    expect(within(tile("Engagements")).getByText("15% below this channel's usual")).toBeInTheDocument();
    expect(within(tile("Engagement rate")).getByText("This channel's usual")).toBeInTheDocument();
    expect(within(tile("Views")).getByText("Not given by this channel")).toBeInTheDocument();
    // A picture has no watch time.
    expect(screen.queryByRole("group", { name: "Average watch time" })).not.toBeInTheDocument();
    expect(screen.getByRole("table", { name: "How it grew: the numbers" })).toBeInTheDocument();

    const list = within(await screen.findByRole("region", { name: "Comments" }));
    expect(await list.findByText("Do you ship outside the city?")).toBeInTheDocument();
    expect(list.getByText("sample-reader-1")).toBeInTheDocument();
    expect(list.getByText("Likes: 3")).toBeInTheDocument();
    expect(list.getByText("We do, everywhere.")).toBeInTheDocument();
    expect(list.getByText("You")).toBeInTheDocument();
    // One of two answers came with the comment.
    expect(list.getByText("More answers on the channel: 1")).toBeInTheDocument();
  });

  it("a video keeps its cover and its numbers; one read on a single day waits for its line; the first post of a channel has no usual", async () => {
    mockApi({
      [`GET ${base}`]: () => ok(postDetail({ post: post({ kind: "video", views: 900, averageWatchSeconds: 14, completionRate: 0.31, postId: null, campaignId: null, campaignTitle: null, text: null }), days: [], usual: { posts: 0, reach: null, engagements: null, engagementRate: null, reachChange: null, engagementsChange: null, engagementRateChange: null } })),
      [`GET ${base}/comments`]: () => ok(comments({ items: [] })),
    });
    await page();
    expect(await screen.findByText("A video is kept here as its cover picture and its numbers. Watch it on the channel.")).toBeInTheDocument();
    expect(screen.getByText("Not from Orvistra")).toBeInTheDocument();
    expect(screen.getByText("No words")).toBeInTheDocument();
    expect(within(tile("Average watch time")).getByText("14 s")).toBeInTheDocument();
    expect(within(tile("Watched to the end")).getByText("31%")).toBeInTheDocument();
    expect(within(tile("Reach")).getByText("No other post of this channel to compare with")).toBeInTheDocument();
    expect(screen.getByText("Its totals at the end of each day. The line shows once they have been read on two days.")).toBeInTheDocument();
    expect(await screen.findByText("No comments yet.")).toBeInTheDocument();
  });

  it("comments: a channel that gives none says so; a channel that does not answer leaves the post standing, and can be asked again; more are read on request", async () => {
    let answer: "not_given" | "fail" | "pages" = "not_given";
    mockApi({
      [`GET ${base}`]: () => ok(postDetail()),
      [`GET ${base}/comments`]: (request) => {
        if (answer === "not_given") return ok(comments({ state: "not_given", items: [] }));
        if (answer === "fail") return apiError(503, "comments_unavailable");
        return new URL(request.url).searchParams.get("cursor") ? ok(comments({ items: [{ ...comments().items[0]!, id: "k9", text: "And abroad?", replies: [], replyCount: 0 }] })) : ok(comments({ nextCursor: "more" }));
      },
    });
    const first = await page();
    expect(await screen.findByText("This channel gives no comments for this post.")).toBeInTheDocument();
    first.unmount();

    answer = "fail";
    await page();
    const list = within(await screen.findByRole("region", { name: "Comments" }));
    expect(await list.findByText(/This did not load\./)).toBeInTheDocument();
    expect(tile("Reach")).toBeInTheDocument();
    answer = "pages";
    fireEvent.click(list.getByRole("button", { name: "Try again" }));
    expect(await list.findByText("Do you ship outside the city?")).toBeInTheDocument();
    fireEvent.click(list.getByRole("button", { name: "Show more" }));
    expect(await list.findByText("And abroad?")).toBeInTheDocument();
    expect(list.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });
});
