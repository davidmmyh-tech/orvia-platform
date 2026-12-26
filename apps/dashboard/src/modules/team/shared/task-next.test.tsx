import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { AfterApproval } from "./task-next";
import type { TaskWork } from "./task.service";

const CAMPAIGN = "GET /v1/workspaces/w1/campaigns/k1";
const draft = (extra: object = {}) => ({ id: "d1", version: 1, text: "Text", fileId: null, pageId: null, preview: false, pictures: [], posts: [], credits: 3, createdAt: "2026-01-12T09:00:00.000Z", ...extra });
const POSTS = [{ channel: "instagram", caption: "Gift sets are here.", callToAction: null, hashtags: [] }];
const work = (extra: object = {}) =>
  ({ taskId: "t1", role: "social", campaignId: "k1", campaignTitle: "Winter launch", chatId: null, approvedAutomatically: false, what: "Three posts", status: "approved", error: null, changeNote: null, changePicture: null, make: null, sourceFileIds: [], cleanFileIds: [], videoFrom: null, scenes: null, sceneFileId: null, faceFileIds: [], full: false, draft: draft({ posts: POSTS }), updatedAt: "2026-01-12T09:00:00.000Z", ...extra }) as unknown as TaskWork;
const show = (task: TaskWork) => renderWithRouter(<AfterApproval workspaceId="w1" work={task} />, "/w/w1/team/tasks");

/** plan-and-tasks.md, Reviewing a draft: what happens next */
describe("what happens to a draft once it is approved", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("posts of a campaign that is created are on the calendar, with the way there", async () => {
    mockApi({ [CAMPAIGN]: () => ok({ id: "k1", state: "created" }) });
    await show(work());
    expect(await screen.findByRole("status")).toHaveTextContent("Its posts are on your calendar.");
    expect(screen.getByRole("link", { name: "Open the calendar" })).toHaveAttribute("href", "/w/w1/calendar");
  });

  it("posts of a campaign with tasks still open are not promised: they wait for every task, and the plan is the way", async () => {
    mockApi({ [CAMPAIGN]: () => ok({ id: "k1", state: "preparing" }) });
    await show(work());
    expect(await screen.findByRole("status")).toHaveTextContent("Its posts go on your calendar once every task of this campaign is approved.");
    expect(screen.getByRole("link", { name: "Open the plan" })).toHaveAttribute("href", "/w/w1/campaigns/k1/plan");
    expect(screen.queryByRole("link", { name: "Open the calendar" })).not.toBeInTheDocument();
  });

  it("a campaign's pictures go with its posts", async () => {
    mockApi({ [CAMPAIGN]: () => ok({ id: "k1", state: "created" }) });
    await show(work({ role: "designer", draft: draft({ pictures: [{ fileId: "f1", prompt: "A banner" }] }) }));
    expect(await screen.findByRole("status")).toHaveTextContent("These pictures are with the campaign's posts on your calendar. The ones a post uses are kept in your files.");
  });

  it("a page is a draft of the store until the person publishes it; a video and work asked directly are in the files", async () => {
    mockApi({});
    const page = await show(work({ role: "web", draft: draft({ pageId: "pg1" }) }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved as a draft page of your store. Shoppers see it only when you publish it there.");
    expect(screen.getByRole("link", { name: /Open the page/ })).toHaveAttribute("href", "/w/w1/website/pages/pg1");
    page.unmount();
    const video = await show(work({ role: "video", make: "video", draft: draft({ fileId: "v1" }) }));
    expect(screen.getByRole("link", { name: "Open Files" })).toHaveAttribute("href", "/w/w1/files");
    video.unmount();
    await show(work({ role: "designer", make: "shots", campaignId: null, campaignTitle: null, draft: draft({ pictures: [{ fileId: "f1", prompt: "" }] }) }));
    expect(screen.getByRole("link", { name: "Open Files" })).toBeInTheDocument();
  });

  it("says nothing for a draft that is not approved, one that leads nowhere, or while the campaign is not known", async () => {
    const requests = mockApi({ [CAMPAIGN]: () => new Promise(() => undefined) });
    const waiting = await show(work({ status: "in_review" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(requests).toHaveLength(0);
    waiting.unmount();
    const text = await show(work({ role: "web", draft: draft() }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    text.unmount();
    await show(work());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [CAMPAIGN]: () => ok({ id: "k1", state: "created" }) });
    await show(work());
    expect(await screen.findByRole("status")).toHaveTextContent("منشوراتها على التقويم بتاعك.");
    expect(screen.getByRole("link", { name: "افتح التقويم" })).toBeInTheDocument();
  });
});
