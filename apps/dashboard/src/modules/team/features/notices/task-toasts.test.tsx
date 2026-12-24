import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { Toaster } from "@orvistra/ui/ui/sonner";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { taskListQuery } from "../../shared/task-queries";
import { TaskToasts } from "./task-toasts";

const list = "/v1/workspaces/w1/team/tasks";
const task = (taskId: string, status: string, extra: object = {}) => ({ taskId, role: "designer", campaignId: "k1", campaignTitle: "Winter launch", chatId: null, approvedAutomatically: false, make: null, sourceFileIds: [], cleanFileIds: [], full: false, what: "Pictures for the winter posts", status, error: null, changeNote: null, changePicture: null, draft: null, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });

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

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const { move } = await watch([task("a", "working")]);
    await move([task("a", "in_review")]);
    expect(await screen.findByText("جاهزة لمراجعتك")).toBeInTheDocument();
    expect(within((await screen.findByText("جاهزة لمراجعتك")).closest("li")!).getByRole("button", { name: "راجع" })).toBeInTheDocument();
  });
});
