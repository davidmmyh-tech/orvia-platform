import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { TasksPage } from "./tasks.page";

const base = "GET /v1/workspaces/w1/team/tasks";
const task = (taskId: string, role: string, status: string, extra: object = {}) => ({ taskId, role, campaignId: "k1", campaignTitle: "Winter launch", chatId: "c1", approvedAutomatically: false, make: null, sourceFileIds: [], cleanFileIds: [], videoFrom: null, scenes: null, sceneFileId: null, faceFileIds: [], full: false, what: `Work ${taskId}`, status, error: null, changeNote: null, changePicture: null, draft: null, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });

function page(group?: "needs_you" | "working" | "done", role?: "web") {
  const onFilter = vi.fn();
  renderWithRouter(<TasksPage workspaceId="w1" group={group} role={role} onFilter={onFilter} />, "/w/w1/team/tasks");
  return onFilter;
}

/** plan-and-tasks.md, Tasks */
describe("TasksPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("lists what needs you first, says how many, marks what was approved automatically, and filters", async () => {
    mockApi({ [base]: () => ok({ items: [task("t1", "web", "in_review"), task("t2", "social", "working"), task("t3", "designer", "approved", { approvedAutomatically: true })], needsYou: 1 }) });
    const onFilter = page();
    const rows = await screen.findAllByRole("listitem");
    expect(rows.map((row) => within(row).getAllByText(/./).at(-1)?.textContent)).toEqual(["Needs review", "Working", "Approved"]);
    expect(within(rows[2]!).getByText("Approved automatically")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Waiting for you/ })).toHaveTextContent("(1)");
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Waiting for you/ }), { button: 0 });
    expect(onFilter).toHaveBeenCalledWith({ group: "needs_you", role: undefined });
  });

  it("says a paused task is paused, with why as a second line; never as Queued", async () => {
    mockApi({ [base]: () => ok({ items: [task("t1", "designer", "queued", { error: "credits_exhausted" }), task("t2", "social", "queued")], needsYou: 1 }) });
    page();
    const rows = await screen.findAllByRole("button", { name: /^Work t/ });
    expect(within(rows[0]!).getByText("Paused")).toBeInTheDocument();
    expect(within(rows[0]!).queryByText("Queued")).not.toBeInTheDocument();
    expect(within(rows[0]!).getByText("Your AI credits ran out. It starts by itself once you have credits.")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Queued")).toBeInTheDocument();
  });

  it("opens a task's review from its row", async () => {
    mockApi({ [base]: () => ok({ items: [task("t1", "web", "in_review")], needsYou: 1 }), "GET /v1/workspaces/w1/team/tasks/t1": () => ok(task("t1", "web", "in_review")) });
    page();
    fireEvent.click(await screen.findByRole("button", { name: /Work t1/ }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("says when there is nothing yet, when a filter matches nothing, and when it did not load", async () => {
    let fail = true;
    mockApi({ [base]: () => (fail ? apiError(403, "team_closed") : ok({ items: [], needsYou: 0 })) });
    page(undefined, "web");
    expect(await screen.findByText(/The tasks did not load\./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No task matches.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show all" })).toBeInTheDocument();
  });

  it("speaks Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [base]: () => ok({ items: [], needsYou: 0 }) });
    page();
    expect(await screen.findByRole("heading", { level: 1, name: "المهام" })).toBeInTheDocument();
    expect(await screen.findByText(/لسه مفيش مهام/)).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /مستنياك/ })).toBeInTheDocument();
  });
});
