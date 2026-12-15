import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { PlanPage } from "./plan.page";

const base = "/v1/workspaces/w1/campaigns/k1/plan";
const none = { status: "none", planning: "open", tasks: [], credits: 0, askedByName: null, approvedAt: null, approvedByName: null };
const task = (id: string, role: string, what: string, extra: object = {}) => ({ id, role, what, products: [], waitsForId: null, status: null, ...extra });
const tasks = [
  task("t1", "copywriter", "A landing page for the gift sets", { products: [{ id: "p1", name: "Classic tote" }] }),
  task("t2", "designer", "A banner for the page", { waitsForId: "t1" }),
  task("t3", "social", "Three posts announcing it"),
];
const draft = { ...none, status: "draft", tasks, credits: 3, askedByName: "Test Owner" };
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

  it("with no plan, asks the Strategist and shows the draft that comes back", async () => {
    const requests = mockApi({ [`GET ${base}`]: () => ok(none), [`POST ${base}`]: () => ok(draft) });
    await page();
    expect(await screen.findByRole("heading", { level: 2, name: "No plan yet" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask for a plan" }));
    expect(await screen.findByRole("heading", { level: 3, name: "1. Copywriter" })).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);

    expect(within(row("1. Copywriter")).getByText("A landing page for the gift sets")).toBeInTheDocument();
    expect(within(row("1. Copywriter")).getByText("Products: Classic tote")).toBeInTheDocument();
    expect(within(row("2. Designer")).getByText("Starts after 1. Copywriter is approved")).toBeInTheDocument();
    expect(screen.getByText("Credits used for the plan: 3")).toBeInTheDocument();
    // Nothing runs before approval: a draft's tasks have no status.
    expect(screen.queryByText("Queued")).not.toBeInTheDocument();
  });

  it("says who must be hired first, with the way to the team", async () => {
    mockApi({ [`GET ${base}`]: () => ok({ ...none, planning: "needs_team" }) });
    await page();
    expect(await screen.findByText("Hire your Strategist first")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open your team" })).toHaveAttribute("href", "/w/w1/team");
    expect(screen.queryByRole("button", { name: "Ask for a plan" })).not.toBeInTheDocument();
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
    expect(screen.getByRole("button", { name: "Edit task 1. Copywriter" })).toBeDisabled();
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
    expect(within(row("1. Copywriter")).getByText("Queued")).toBeInTheDocument();
    expect(screen.getByText(/Approved by Test Owner on Jan 12, 2026/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit task|Remove task|Approve the plan|Ask again/ })).not.toBeInTheDocument();
  });

  it("says why an action was refused and leaves the plan as it was", async () => {
    mockApi({
      [`GET ${base}`]: () => ok(draft),
      [`POST ${base}`]: () => apiError(422, "plan_failed"),
      [`POST ${base}/approve`]: () => apiError(409, "plan_needs_team"),
    });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Ask again" }));
    expect(await screen.findByText("Your Strategist didn't return a plan this time. Try again.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve the plan" }));
    expect(await screen.findByText(/Hire the Strategist and at least one more role first/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "1. Copywriter" })).toBeInTheDocument();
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

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => ok(approved) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "الخطة" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "2. المصمم" })).toBeInTheDocument();
    expect(screen.getByText("تنتظر مهمة أخرى")).toBeInTheDocument();
  });
});
