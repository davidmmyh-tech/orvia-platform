import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount } from "@/test/me-fixtures";
import { mockApi, renderWithRouter } from "@/test/render";
import type { Post } from "../../shared/posts.service";
import { BlockedPosts, blockedPosts } from "./blocked-posts";

const post = (id: string, state: string, reason: string | null) => ({ id, publish: { state, reason } }) as unknown as Post;
const POSTS = [post("a", "scheduled", "plan_required"), post("b", "scheduled", "no_account"), post("c", "scheduled", "reconnect_needed"), post("d", "scheduled", "no_picture"), post("e", "scheduled", null), post("f", "failed", "provider_refused"), post("g", "published", null)];
const show = (posts: Post[], account = meAccount()) => renderWithRouter(<BlockedPosts workspaceId="w1" posts={posts} account={account} />, "/w/w1/calendar");

/** social-publishing.md, States */
describe("the posts that will not go out", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("are the scheduled ones the API gives a reason for, by where each is settled", () => {
    expect(blockedPosts(POSTS)).toEqual({ total: 4, plan: 1, channels: 2, other: 1 });
    expect(blockedPosts([post("e", "scheduled", null)])).toEqual({ total: 0, plan: 0, channels: 0, other: 0 });
  });

  it("are counted above the calendar with why and the way: the plans for the owner, the channels page", async () => {
    mockApi({});
    await show(POSTS, meAccount({ plan: "none" }));
    expect(screen.getByText("4 posts in this month will not go out as they are")).toBeInTheDocument();
    expect(screen.getByText("Waiting for a plan that includes marketing: 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/accounts/a1/billing/plans");
    expect(screen.getByText("Waiting for their channel to be connected or set up: 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open channels" })).toHaveAttribute("href", "/w/w1/channels");
    expect(screen.getByText("Needing a change to the post itself: 1. Open each one to see what.")).toBeInTheDocument();
  });

  it("give who may not choose a plan the words for it: asking the owner with no plan, who chooses otherwise", async () => {
    mockApi({});
    const none = await show([POSTS[0]!], meAccount({ role: "member", plan: "none" }));
    expect(screen.getByText("1 post in this month will not go out as it is")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask the owner" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    none.unmount();
    await show([POSTS[0]!], meAccount({ role: "admin" }));
    expect(screen.getByText("The account's owner chooses the plan.")).toBeInTheDocument();
  });

  it("say nothing when every post can go out", async () => {
    const { container } = await show([post("e", "scheduled", null), post("g", "published", null)]);
    expect(container).toBeEmptyDOMElement();
  });

  it("work in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({});
    await show(POSTS);
    expect(screen.getByText(/منشورات في الشهر ده مش هتتنشر وهي كده$/)).toBeInTheDocument();
    expect(screen.getByText(/^مستنية باقة فيها التسويق/)).toBeInTheDocument();
  });
});
