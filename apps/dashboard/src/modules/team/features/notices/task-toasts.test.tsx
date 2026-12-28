import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { Toaster } from "@orvistra/ui/ui/sonner";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { waitingKey } from "@/lib/review/waiting-key";
import { meQuery } from "@/lib/session";
import { meAccount } from "@/test/me-fixtures";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { taskListQuery } from "../../shared/task-queries";
import { TaskToasts } from "./task-toasts";

const list = "/v1/workspaces/w1/team/tasks";
const task = (taskId: string, status: string, extra: object = {}) => ({ taskId, role: "designer", campaignId: "k1", campaignTitle: "Winter launch", chatId: null, approvedAutomatically: false, make: null, sourceFileIds: [], cleanFileIds: [], videoFrom: null, scenes: null, sceneFileId: null, faceFileIds: [], full: false, what: "Pictures for the winter posts", status, error: null, changeNote: null, changePicture: null, draft: null, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });

/** The watcher with the place its toasts show, and the tasks the API answers with now. */
async function watch(first: object[]) {
  let now = first;
  const requests = mockApi({ [`GET ${list}`]: () => ok({ items: now, needsYou: 0 }) });
  await renderWithRouter(
    <>
      <Toaster dir="ltr" closeLabel="Close" regionLabel="Notices" />
      <TaskToasts workspaceId="w1" />
    </>,
  );
  // The first reading has arrived and been taken as how things stand.
  await vi.waitFor(() => expect(queryClient.getQueryState(taskListQuery("w1", {}).queryKey)?.status).toBe("success"));
  await act(async () => {});
  expect(requests).toHaveLength(1);
  /** The tasks moved, and are read again. */
  const move = async (next: object[]) => {
    now = next;
    await act(() => queryClient.invalidateQueries({ queryKey: ["workspaces", "w1", "team"] }));
  };
  return { move };
}

/** docs/features/plan-and-tasks.md, Notices */
describe("TaskToasts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    queryClient.clear();
    window.localStorage.clear();
  });

  it("says nothing about what was already there, then tells work that started, with the way to it", async () => {
    const { move } = await watch([task("a", "in_review")]);
    expect(screen.queryByText("Ready for your review")).not.toBeInTheDocument();

    await move([task("a", "in_review"), task("b", "queued")]);
    expect(await screen.findByText("Your team is on it")).toBeInTheDocument();
    expect(screen.getByText("Designer: Pictures for the winter posts")).toBeInTheDocument();
    fireEvent.click(within(screen.getByText("Your team is on it").closest("li")!).getByRole("button", { name: "View" }));
    expect(await screen.findByText("page: /w/w1/team/tasks?group=working")).toBeInTheDocument();
  });

  it("tells a draft that is ready, and leads to the review", async () => {
    const { move } = await watch([task("a", "working")]);
    await move([task("a", "in_review")]);
    fireEvent.click(within((await screen.findByText("Ready for your review")).closest("li")!).getByRole("button", { name: "Review" }));
    expect(await screen.findByText("page: /w/w1/team/tasks?group=needs_you")).toBeInTheDocument();
  });

  it("a draft asked for in a chat leads to its card there", async () => {
    const chat = "00000000-0000-4000-8000-0000000000c1";
    const own = { campaignId: null, campaignTitle: null, make: "shots", chatId: chat, what: "Shots of the tote" };
    const { move } = await watch([task("ca", "working", own), task("cb", "working", { chatId: chat }), task("cc", "working", { chatId: chat })]);
    await move([task("ca", "in_review", own), task("cb", "working", { chatId: chat }), task("cc", "working", { chatId: chat })]);
    fireEvent.click(within((await screen.findByText(/Product shots|Shots of the tote/)).closest("li")!).getByRole("button", { name: "Review" }));
    expect(await screen.findByText(`page: /w/w1?c=${chat}&work=ca`)).toBeInTheDocument();
  });

  it("a campaign's drafts lead to the campaign's one card in its chat", async () => {
    const chat = "00000000-0000-4000-8000-0000000000c1";
    const { move } = await watch([task("db", "working", { chatId: chat }), task("dc", "working", { chatId: chat })]);
    await move([task("db", "in_review", { chatId: chat }), task("dc", "in_review", { chatId: chat })]);
    fireEvent.click(within((await screen.findByText(/2 drafts/)).closest("li")!).getByRole("button", { name: "Review" }));
    expect(await screen.findByText(`page: /w/w1?c=${chat}&work=k1`)).toBeInTheDocument();
  });

  it("nothing is told to a person looking at the chat that asked: its card shows the draft; another chat's is told", async () => {
    let now = [task("ea", "working", { chatId: "c1" }), task("eb", "working", { chatId: "c2", what: "A banner" })];
    mockApi({ [`GET ${list}`]: () => ok({ items: now, needsYou: 0 }) });
    const { router } = await renderWithRouter(
      <>
        <Toaster dir="ltr" closeLabel="Close" regionLabel="Notices" />
        <TaskToasts workspaceId="w1" />
      </>,
      "/w/w1",
    );
    await act(() => router.navigate({ to: "/w/w1", search: { c: "c1" } } as never));
    await vi.waitFor(() => expect(queryClient.getQueryState(taskListQuery("w1", {}).queryKey)?.status).toBe("success"));
    await act(async () => {});
    // Each reading reaches the page before the next one, as seconds apart in use: the query client tells it a tick later.
    const read = async () => {
      await act(() => queryClient.invalidateQueries({ queryKey: ["workspaces", "w1", "team"] }));
      await act(() => new Promise<void>((done) => setTimeout(done, 20)));
    };
    now = [task("ea", "in_review", { chatId: "c1", what: "A poster" }), now[1]!];
    await read();
    expect(screen.queryByText("Designer: A poster")).not.toBeInTheDocument();
    now = [now[0]!, task("eb", "in_review", { chatId: "c2", what: "A banner" })];
    await read();
    expect(await screen.findByText("Designer: A banner")).toBeInTheDocument();
  });

  it("a ready toast goes once its draft is answered anywhere; one about several says how many are left, then goes", async () => {
    const words = { what: "A banner for the sale" };
    const { move } = await watch([task("w1", "working", words)]);
    await move([task("w1", "in_review", words)]);
    const own = (await screen.findByText("Designer: A banner for the sale")).closest("li")!;
    // Read again while it still waits: it stays.
    await move([task("w1", "in_review", words)]);
    expect(own).toBeInTheDocument();
    await move([task("w1", "approved", words)]);
    await vi.waitFor(() => expect(screen.queryByText("Designer: A banner for the sale")).not.toBeInTheDocument());

    const three = (one: string, two: string, last: string) => [task("w2", one, words), task("w3", two, { what: "The last one" }), task("w4", last, words)];
    await move(three("working", "working", "working"));
    await move(three("in_review", "in_review", "in_review"));
    expect(await screen.findByText("3 drafts are ready for your review")).toBeInTheDocument();
    // Sent back, and one approved: the one left is told by its name.
    await move(three("changes_requested", "in_review", "approved"));
    expect(await screen.findByText("Designer: The last one")).toBeInTheDocument();
    expect(screen.queryByText("3 drafts are ready for your review")).not.toBeInTheDocument();
    await move(three("changes_requested", "discarded", "approved"));
    await vi.waitFor(() => expect(screen.queryByText("Designer: The last one")).not.toBeInTheDocument());
  });

  it("a 3D model leads to the product studio; several of a kind are one toast; a failure says where to see why", async () => {
    const { move } = await watch([task("m", "working", { role: "product", make: "model3d", campaignId: null, what: "" }), task("a", "working"), task("b", "working"), task("c", "working")]);
    await move([task("m", "in_review", { role: "product", make: "model3d", campaignId: null, what: "" }), task("a", "working"), task("b", "working"), task("c", "working")]);
    // The toast's own button: one from an earlier test may still be leaving the page.
    const model = (await screen.findByText("Product designer: 3D model")).closest("li")!;

    await move([task("a", "approved", { approvedAutomatically: true }), task("b", "approved", { approvedAutomatically: true }), task("c", "failed", { error: "failed" })]);
    expect(await screen.findByText("2 drafts are done, and approved for you")).toBeInTheDocument();
    expect(screen.getByText("This didn't work")).toBeInTheDocument();
    expect(within(screen.getByText("This didn't work").closest("li")!).getByRole("button", { name: "See why" })).toBeInTheDocument();

    fireEvent.click(within(model).getByRole("button", { name: "Review" }));
    expect(await screen.findByText("page: /w/w1/team/product")).toBeInTheDocument();
  });

  it("a ready video asked in the studio leads to the video studio", async () => {
    const studio = { role: "video", make: "video", campaignId: null, what: "" };
    const { move } = await watch([task("v2", "working", studio)]);
    await move([task("v2", "in_review", studio)]);
    const own = (await screen.findByText("Videographer: Video")).closest("li")!;
    fireEvent.click(within(own).getByRole("button", { name: "Review" }));
    expect(await screen.findByText("page: /w/w1/team/video")).toBeInTheDocument();
  });

  it("a video asked in the studio is called a video and leads there; a campaign's is called by its task and leads to Tasks", async () => {
    const studio = { role: "video", make: "video", campaignId: null, what: "Slow and calm" };
    const planned = { role: "video", make: "video", what: "A short video of the gift sets" };
    const { move } = await watch([task("v3", "working", studio), task("p", "working", planned)]);
    await move([task("v3", "in_review", studio), task("p", "working", planned)]);
    // Its own ids: a toast is told once per task and state, and one from the test before may still be leaving.
    expect((await screen.findAllByText("Videographer: Video")).length).toBeGreaterThan(0);
    await move([task("v3", "in_review", studio), task("p", "in_review", planned)]);
    const plans = (await screen.findByText("Videographer: A short video of the gift sets")).closest("li")!;

    fireEvent.click(within(plans).getByRole("button", { name: "Review" }));
    expect(await screen.findByText("page: /w/w1/team/tasks?group=needs_you")).toBeInTheDocument();
  });

  it("tells work that is paused with why, once, and gives the owner the way to settle it", async () => {
    let now: object[] = [task("q", "working")];
    mockApi({ [`GET ${list}`]: () => ok({ items: now, needsYou: 0 }) });
    await renderWithRouter(
      <>
        <Toaster dir="ltr" closeLabel="Close" regionLabel="Notices" />
        <TaskToasts workspaceId="w1" account={meAccount({ plan: "none" })} />
      </>,
    );
    await vi.waitFor(() => expect(queryClient.getQueryState(taskListQuery("w1", {}).queryKey)?.status).toBe("success"));
    await act(async () => {});
    now = [task("q", "queued", { error: "plan_required" })];
    await act(() => queryClient.invalidateQueries({ queryKey: ["workspaces", "w1", "team"] }));
    const toast = (await screen.findByText("Work is paused")).closest("li")!;
    expect(within(toast).getByText(/^Designer: Pictures for the winter posts\. Your AI credits are used up/)).toBeInTheDocument();
    fireEvent.click(within(toast).getByRole("button", { name: "Choose a plan" }));
    expect(await screen.findByText("page: /accounts/a1/billing/plans")).toBeInTheDocument();
  });

  it("a paused task whose way on is not the person's leads to the tasks to see why", async () => {
    const { move } = await watch([task("r", "working")]);
    await move([task("r", "queued", { error: "ai_media_closed" })]);
    // Found by its own words: a toast from the test before may still be leaving the page.
    const toast = (await screen.findByText(/Designs are off for now/)).closest("li")!;
    expect(within(toast).getByText("Work is paused")).toBeInTheDocument();
    fireEvent.click(within(toast).getByRole("button", { name: "See why" }));
    expect(await screen.findByText("page: /w/w1/team/tasks")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const { move } = await watch([task("a", "working")]);
    await move([task("a", "in_review")]);
    expect(await screen.findByText("جاهزة لمراجعتك")).toBeInTheDocument();
    expect(within((await screen.findByText("جاهزة لمراجعتك")).closest("li")!).getByRole("button", { name: "راجع" })).toBeInTheDocument();
  });

  it("work that ended has used credits: those left, and what waits, are read again; work that starts changes neither", async () => {
    const { move } = await watch([]);
    queryClient.setQueryData(meQuery.queryKey, null);
    queryClient.setQueryData(waitingKey("w1"), []);
    const stale = () => [meQuery.queryKey, waitingKey("w1")].map((key) => queryClient.getQueryState(key)?.isInvalidated);
    await move([task("e1", "working", { what: "Pictures for the silk ties" })]);
    expect(await screen.findByText("Designer: Pictures for the silk ties")).toBeInTheDocument();
    expect(stale()).toEqual([false, false]);
    await move([task("e1", "in_review", { what: "Pictures for the silk ties" })]);
    await vi.waitFor(() => expect(stale()).toEqual([true, true]));
  });
});
