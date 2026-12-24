import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { planRefreshMs } from "../../shared/plan-queries";
import type { Plan } from "../../shared/plan.service";
import { PlanPage } from "./plan.page";

const base = "/v1/workspaces/w1/campaigns/k1/plan";
const none = { id: null, status: "none", tasks: [], credits: 0, askedByName: null, approvedAt: null, approvedByName: null };
const task = (id: string, role: string, what: string, extra: object = {}) => ({ id, role, what, products: [], waitsForId: null, status: null, error: null, credits: 0, ...extra });
const tasks = [
  task("t1", "web", "A landing page for the gift sets", { products: [{ id: "p1", name: "Classic tote" }] }),
  task("t2", "designer", "A banner for the page", { waitsForId: "t1" }),
  task("t3", "social", "Three posts announcing it"),
];
const draft = { ...none, id: "plan-1", status: "draft", tasks, credits: 3, askedByName: "Test Owner" };
const approved = {
  ...draft,
  status: "approved",
  tasks: [{ ...tasks[0], status: "queued" }, { ...tasks[1], status: "waiting" }, { ...tasks[2], status: "queued" }],
  approvedAt: "2026-01-12T09:00:00.000Z",
  approvedByName: "Test Owner",
};

const page = () => renderWithRouter(<PlanPage workspaceId="w1" campaignId="k1" />, "/w/w1/campaigns/k1/plan");
const row = (name: string) => screen.getByRole("heading", { level: 3, name }).closest("li")!;

describe("PlanPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("with no plan, asks the Team lead and shows the draft that comes back", async () => {
    const requests = mockApi({ [`GET ${base}`]: () => ok(none), [`POST ${base}`]: () => ok(draft) });
    await page();
    expect(await screen.findByRole("heading", { level: 2, name: "No plan yet" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask for a plan" }));
    expect(await screen.findByRole("heading", { level: 3, name: "1. Web designer" })).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);

    expect(within(row("1. Web designer")).getByText("A landing page for the gift sets")).toBeInTheDocument();
    expect(within(row("1. Web designer")).getByText("Products: Classic tote")).toBeInTheDocument();
    expect(within(row("2. Designer")).getByText("Starts after 1. Web designer is approved")).toBeInTheDocument();
    expect(screen.getByText("Credits used for the plan: 3")).toBeInTheDocument();
    // The plan itself can be rated, like everything the team makes.
    expect(screen.getByRole("button", { name: "Good plan" })).toBeInTheDocument();
    // Nothing runs before approval: a draft's tasks have no status.
    expect(screen.queryByText("Queued")).not.toBeInTheDocument();
  });

  it("edits one task at a time and removes a task, showing what the API saved", async () => {
    const edited = { ...draft, tasks: [tasks[0], { ...tasks[1], what: "A wide banner" }, tasks[2]] };
    const requests = mockApi({
      [`GET ${base}`]: () => ok(draft),
      [`PUT ${base}/tasks/t2`]: () => ok(edited),
      [`DELETE ${base}/tasks/t3`]: () => ok({ ...edited, tasks: edited.tasks.slice(0, 2) }),
    });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Edit task 2. Designer" }));
    // One row open: the others, approving and asking again wait.
    expect(screen.getByRole("button", { name: "Edit task 1. Web designer" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Approve the plan" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ask again" })).toBeDisabled();

    // Nothing is sent while the text is empty.
    fireEvent.change(screen.getByLabelText("What to make"), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.getByLabelText("What to make")).toHaveAttribute("aria-invalid", "true"));
    expect(requests.some((r) => r.method === "PUT")).toBe(false);

    fireEvent.change(screen.getByLabelText("What to make"), { target: { value: " A wide banner " } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await within(row("2. Designer")).findByText("A wide banner")).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ what: "A wide banner" });
    expect(screen.queryByLabelText("What to make")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove task 3. Social manager" }));
    await waitFor(() => expect(screen.queryByRole("heading", { level: 3, name: "3. Social manager" })).not.toBeInTheDocument());
  });

  it("approves the plan: the tasks get a status and can no longer be changed", async () => {
    mockApi({ [`GET ${base}`]: () => ok(draft), [`POST ${base}/approve`]: () => ok(approved) });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Approve the plan" }));
    expect(await within(row("2. Designer")).findByText("Waiting")).toBeInTheDocument();
    expect(within(row("1. Web designer")).getByText("Queued")).toBeInTheDocument();
    expect(screen.getByText(/Approved by Test Owner on Jan 12, 2026/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit task|Remove task|Approve the plan|Ask again/ })).not.toBeInTheDocument();
  });

  it("says why an action was refused and leaves the plan as it was", async () => {
    mockApi({
      [`GET ${base}`]: () => ok(draft),
      [`POST ${base}`]: () => apiError(422, "plan_failed"),
      [`POST ${base}/approve`]: () => apiError(403, "forbidden"),
    });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Ask again" }));
    expect(await screen.findByText("Your team lead didn't return a plan this time. Try again.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve the plan" }));
    expect(await screen.findByText("You don't have access to this.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "1. Web designer" })).toBeInTheDocument();
  });

  it("says when the plan did not load, or its campaign is gone", async () => {
    let fail = true;
    mockApi({ [`GET ${base}`]: () => (fail ? apiError(403, "forbidden") : ok(none)) });
    await page();
    expect(await screen.findByText("The plan did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 2, name: "No plan yet" })).toBeInTheDocument();
  });

  it("says when its campaign is gone, with the way back to the campaigns", async () => {
    mockApi({ [`GET ${base}`]: () => apiError(404, "not_found") });
    await page();
    expect(await screen.findByText("This campaign is not here any more.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open campaigns" })).toHaveAttribute("href", "/w/w1/campaigns");
  });

  it("opens a task's draft from its row, and approves it there", async () => {
    let status = "in_review";
    const plan = () => ({ ...approved, tasks: [{ ...tasks[0], status }, { ...tasks[1], status: "waiting" }] });
    const work = () => ({ taskId: "t1", role: "web", campaignId: "k1", campaignTitle: "Winter launch", what: tasks[0]!.what, status, error: null, changeNote: null, make: null, sourceFileIds: [], cleanFileIds: [], full: false, changePicture: null, draft: { id: "d1", version: 1, text: "Give warmth this winter.", fileId: null, preview: false, pictures: [], posts: [], createdAt: "2026-01-12T09:00:00.000Z" }, updatedAt: "2026-01-12T09:00:00.000Z" });
    mockApi({
      [`GET ${base}`]: () => ok(plan()),
      "GET /v1/workspaces/w1/team/tasks/t1": () => ok(work()),
      "GET /v1/workspaces/w1/feedback/task_draft": () => ok({ items: [] }),
      "PUT /v1/workspaces/w1/feedback/task_draft/d1": () => ok({ rating: "good", reportReason: null, notes: null }),
      "POST /v1/workspaces/w1/team/tasks/t1/approve": () => {
        status = "approved";
        return ok(work());
      },
    });
    await page();
    await screen.findByRole("heading", { level: 3, name: "1. Web designer" });
    expect(within(row("2. Designer")).queryByRole("button")).not.toBeInTheDocument();
    fireEvent.click(within(row("1. Web designer")).getByRole("button", { name: "Review the draft of task 1. Web designer" }));
    const dialog = await screen.findByRole("dialog", { name: "The Web designer's draft" });
    expect(await within(dialog).findByText("Give warmth this winter.")).toBeInTheDocument();
    // The person rates the draft where they review it.
    fireEvent.click(within(dialog).getByRole("button", { name: "Good draft" }));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Good draft" })).toHaveAttribute("aria-pressed", "true"));
    fireEvent.click(within(dialog).getByRole("button", { name: /^Approve/ }));
    expect(await within(dialog).findByText("Approved")).toBeInTheDocument();
    // The plan behind it follows.
    await waitFor(() => expect(screen.getByRole("button", { name: "See the draft of task 1. Web designer", hidden: true })).toBeInTheDocument());
  });

  it("shows what a task used, why it is paused or failed, and runs a failed one again", async () => {
    const ran = {
      ...approved,
      tasks: [
        { ...tasks[0], status: "in_review", credits: 1240 },
        { ...tasks[1], status: "queued", error: "credits_exhausted" },
        { ...tasks[2], status: "failed", error: "failed", credits: 2 },
      ],
    };
    const again = { ...ran, tasks: [ran.tasks[0], ran.tasks[1], { ...tasks[2], status: "in_review", credits: 5 }] };
    const requests = mockApi({ [`GET ${base}`]: () => ok(ran), [`POST ${base}/tasks/t3/retry`]: () => ok(again) });
    await page();
    await screen.findByRole("heading", { level: 3, name: "1. Web designer" });
    expect(within(row("1. Web designer")).getByText("Credits used: 1,240")).toBeInTheDocument();
    expect(within(row("1. Web designer")).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Review the draft of task 1. Web designer"]);
    expect(within(row("2. Designer")).getByText(/Paused: your AI credits ran out/)).toBeInTheDocument();
    expect(within(row("2. Designer")).queryByText(/Credits used/)).not.toBeInTheDocument();
    expect(within(row("3. Social manager")).getByText("This didn't work this time. Run it again.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Run task 3. Social manager again" }));
    expect(await within(row("3. Social manager")).findByText("Needs review")).toBeInTheDocument();
    expect(within(row("3. Social manager")).getByText("Credits used: 5")).toBeInTheDocument();
    // The paused one can be run again too, without waiting: its credits may be back.
    expect(screen.getAllByRole("button", { name: /Run task/ }).map((b) => b.getAttribute("aria-label"))).toEqual(["Run task 2. Designer again"]);
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
  });

  it("says when running a task again was refused, and leaves it as it was", async () => {
    const failed = { ...approved, tasks: [{ ...tasks[0], status: "failed", error: "failed" }] };
    mockApi({ [`GET ${base}`]: () => ok(failed), [`POST ${base}/tasks/t1/retry`]: () => apiError(409, "task_not_retryable") });
    await page();
    expect(await screen.findByText(/This didn.t work this time/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run task 1. Web designer again" }));
    expect(await screen.findByText("This task didn't fail, so there is nothing to run again.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run task 1. Web designer again" })).toBeEnabled();
  });

  it("follows the tasks while one can move, slowly while one is paused, and then stops", () => {
    const withTasks = (...each: object[]) => ({ ...approved, tasks: each.map((extra, index) => task(`t${String(index)}`, "social", "Posts", extra)) }) as unknown as Plan;
    expect(planRefreshMs(undefined)).toBe(false);
    expect(planRefreshMs(draft as unknown as Plan)).toBe(false);
    expect(planRefreshMs(withTasks({ status: "in_review" }, { status: "working" }))).toBe(5_000);
    expect(planRefreshMs(withTasks({ status: "queued" }, { status: "waiting" }))).toBe(5_000);
    expect(planRefreshMs(withTasks({ status: "queued", error: "credits_exhausted" }, { status: "failed", error: "failed" }))).toBe(60_000);
    expect(planRefreshMs(withTasks({ status: "in_review" }, { status: "waiting" }, { status: "failed", error: "failed" }, { status: "cancelled" }))).toBe(false);
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => ok(approved) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "الخطة" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "2. المصمم" })).toBeInTheDocument();
    expect(screen.getByText("مستنية مهمة تانية")).toBeInTheDocument();
    cleanup();
    mockApi({ [`GET ${base}`]: () => ok({ ...approved, tasks: [{ ...tasks[0], status: "failed", error: "failed", credits: 7 }] }) });
    await page();
    expect(await screen.findByText("ما نجحتش المرة دي. شغّلها تاني.")).toBeInTheDocument();
    expect(screen.getByText(/الرصيد المستخدم: /)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "شغّل المهمة 1. مصمم الموقع تاني" })).toBeInTheDocument();
  });
});
