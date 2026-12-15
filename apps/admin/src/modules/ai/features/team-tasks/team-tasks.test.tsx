import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { TeamTasks } from "./team-tasks";

const stat = (label: string) => screen.getByText(label).closest("div")!.parentElement!;
const STATUSES = ["queued", "waiting", "working", "in_review", "approved", "changes_requested", "failed", "cancelled"];
const task = (id: string, extra: object) => ({ id, accountId: "a1", workspaceId: "w1", workspaceName: "Tote House", campaignId: "k1", role: "designer", status: "failed", error: "failed", stuck: false, startedAt: "2027-01-02T09:00:00.000Z", updatedAt: "2027-01-02T09:01:00.000Z", credits: 4, ...extra });
const view = (attention: object[], stuck = 0) => ({
  byStatus: STATUSES.map((status, index) => ({ status, tasks: index + 1 })),
  stuck,
  stuckMinutes: 30,
  byRole: [
    { role: "strategist", tasks: 0, credits: 0 },
    { role: "copywriter", tasks: 14, credits: 1840 },
    { role: "social", tasks: 9, credits: 300 },
    { role: "designer", tasks: 7, credits: 2100 },
  ],
  attention,
});
const all = [task("t1", {}), task("t2", { role: "copywriter", status: "working", error: null, stuck: true }), task("t3", { role: "social", status: "queued", error: "credits_exhausted", workspaceName: "Second Shop" })];
const page = () => renderWithApp(<TeamTasks accountLink={(accountId) => <a href={`/accounts/${accountId}`}>Open account</a>} />);
const row = (name: string) => screen.getByRole("button", { name }).closest("tr")!;

describe("TeamTasks", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows tasks per status, credits by role, and why each task needs someone", async () => {
    mockApi({ "GET /v1/admin/team-tasks": () => ok(view(all, 1)) });
    page();
    expect(await screen.findByText("Stuck (working over 30 minutes)")).toBeInTheDocument();
    expect(within(stat("Stuck (working over 30 minutes)")).getByText("1")).toBeInTheDocument();
    expect(within(stat("Needs review")).getByText("4")).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Copywriter" }).closest("tr")!).getByText("1,840")).toBeInTheDocument();

    const failed = row("Run again: Designer task of Tote House");
    expect(within(failed).getByText("The model gave nothing usable")).toBeInTheDocument();
    expect(within(failed).getByRole("link", { name: "Open account" })).toHaveAttribute("href", "/accounts/a1");
    expect(within(row("Run again: Copywriter task of Tote House")).getByText("Stuck")).toBeInTheDocument();
    // A paused task starts again by itself: it can only be cancelled.
    const paused = row("Cancel: Social manager task of Second Shop");
    expect(within(paused).getByText("Paused: the account's credits ran out")).toBeInTheDocument();
    expect(within(paused).queryByRole("button", { name: /Run again/ })).not.toBeInTheDocument();
  });

  it("runs a task again and shows what the API answered; says when it was refused", async () => {
    let refuse = true;
    const requests = mockApi({
      "GET /v1/admin/team-tasks": () => ok(view(all, 1)),
      "POST /v1/admin/team-tasks/t1/retry": () => (refuse ? apiError(409, "task_not_retryable") : ok(view([all[1]!, all[2]!], 1))),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Run again: Designer task of Tote House" }));
    expect(await screen.findByText("This task didn't fail, so there is nothing to run again.")).toBeInTheDocument();
    refuse = false;
    fireEvent.click(screen.getByRole("button", { name: "Run again: Designer task of Tote House" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Run again: Designer task of Tote House" })).not.toBeInTheDocument());
    expect(screen.queryByText("This task didn't fail, so there is nothing to run again.")).not.toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(2);
  });

  it("cancels a task only after it is confirmed, and says when it was refused", async () => {
    let refuse = true;
    const requests = mockApi({
      "GET /v1/admin/team-tasks": () => ok(view(all)),
      "POST /v1/admin/team-tasks/t3/cancel": () => (refuse ? apiError(409, "task_not_cancellable") : ok(view([]))),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel: Social manager task of Second Shop" }));
    const dialog = await screen.findByRole("dialog", { name: "Cancel this task?" });
    expect(within(dialog).getByText(/The Social manager task of Second Shop is cancelled, and so are the tasks waiting for it/)).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel the task" }));
    expect(await within(dialog).findByText("This task has already ended, so it can't be cancelled.")).toBeInTheDocument();
    refuse = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel the task" }));
    expect(await screen.findByText("No task is failed, stuck or paused.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("says when the tasks could not be read, and reads them again on request", async () => {
    let fail = true;
    mockApi({ "GET /v1/admin/team-tasks": () => (fail ? apiError(403, "forbidden") : ok(view([]))) });
    page();
    expect(await screen.findByText("The tasks could not be read.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No task is failed, stuck or paused.")).toBeInTheDocument();
  });
});
