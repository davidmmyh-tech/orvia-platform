import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { aheadOf, ComingUp } from "./coming-up";

const POSTS = "GET /v1/workspaces/w1/posts";
const post = (id: string, state: string, extra: object = {}) => ({ id, campaignId: "k1", campaignTitle: "Winter launch", channel: "instagram", caption: `Caption ${id}`, callToAction: null, hashtags: [], fileId: null, scheduledAt: "2026-12-23T10:00:00.000Z", createdAt: "2026-12-20T10:00:00.000Z", publish: { state, reason: null, publishedAt: null, url: null, storeLink: false }, ...extra });
const show = () => renderWithRouter(<ComingUp workspaceId="w1" />, "/w/w1");

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("aheadOf", () => {
  it("is the next 7 days from now", () => {
    expect(aheadOf(new Date("2026-12-22T10:00:00.000Z"))).toEqual({ from: "2026-12-22T10:00:00.000Z", to: "2026-12-29T10:00:00.000Z" });
  });
});

/** workspace-home.md, Coming up */
describe("ComingUp", () => {
  it("lists what is still to go out, says what stands in a post's way, and leads to the calendar", async () => {
    mockApi({ [POSTS]: () => ok({ posts: [post("p1", "published"), post("p2", "scheduled"), post("p3", "scheduled", { publish: { state: "scheduled", reason: "no_account", publishedAt: null, url: null, storeLink: false } }), post("p4", "publishing", { channel: null })] }) });
    await show();
    expect(await screen.findByText("Caption p2")).toBeInTheDocument();
    expect(screen.queryByText("Caption p1")).not.toBeInTheDocument();
    expect(screen.getByText("Caption p3").closest("a")).toHaveTextContent("Needs a fix");
    expect(screen.getByText("Caption p4").closest("a")).toHaveTextContent("No channel picked");
    expect(screen.getByText("Caption p2").closest("a")).toHaveAttribute("href", "/w/w1/calendar");
  });

  it("says which of them goes out as a video", async () => {
    mockApi({ [POSTS]: () => ok({ posts: [post("p1", "scheduled", { video: { fileId: "v1", width: 720, height: 1280, durationMs: 10_000 }, videoAvailable: true }), post("p2", "scheduled")] }) });
    await show();
    expect((await screen.findByText("Caption p1")).closest("a")).toHaveTextContent("Instagram · Video · Winter launch");
    expect(screen.getByText("Caption p2").closest("a")).not.toHaveTextContent("Video");
  });

  it("says when nothing is planned", async () => {
    mockApi({ [POSTS]: () => ok({ posts: [] }) });
    await show();
    expect(await screen.findByText("Nothing is planned for the next 7 days.")).toBeInTheDocument();
  });

  it("says when the posts did not load", async () => {
    mockApi({ [POSTS]: () => apiError(500, "internal_error") });
    await show();
    expect(await screen.findByText(/The next posts did not load\./, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
