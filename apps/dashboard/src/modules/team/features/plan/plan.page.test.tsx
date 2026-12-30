import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { planRefreshMs } from "../../shared/plan-queries";
import type { Plan } from "../../shared/plan.service";
import { PlanPage } from "./plan.page";

const base = "/v1/workspaces/w1/campaigns/k1/plan";
const none = { id: null, status: "none", direction: "", tasks: [], credits: 0, askedByName: null, approvedAt: null, approvedByName: null };
const task = (id: string, role: string, what: string, extra: object = {}) => ({ id, role, what, products: [], waitsForId: null, brief: null, dropped: [], status: null, error: null, credits: 0, ...extra });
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

const PICTURES = { pictures: [{ shows: "The tote on a shelf", products: [{ name: "Classic tote", photos: ["p1"] }], format: "square" }] };
const PAGE = { page: { purpose: "Sell the gift sets", sections: ["A hero with the offer", "The three sets"] } };

const page = () => renderWithRouter(<PlanPage workspaceId="w1" campaignId="k1" />, "/w/w1/campaigns/k1/plan");
const row = (name: string) => screen.getByRole("heading", { level: 3, name }).closest("li")!;

describe("PlanPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("with no plan, asks the Team chat and shows the draft that comes back", async () => {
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
    expect(await screen.findByText("The Team chat didn't return a plan this time. Try again.")).toBeInTheDocument();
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
    const work = () => ({ taskId: "t1", role: "web", campaignId: "k1", campaignTitle: "Winter launch", what: tasks[0]!.what, status, error: null, changeNote: null, make: null, sourceFileIds: [], cleanFileIds: [], brief: null, direction: null, faceFileIds: [], full: false, changePicture: null, draft: { id: "d1", version: 1, text: "Give warmth this winter.", fileId: null, preview: false, pictures: [], posts: [], createdAt: "2026-01-12T09:00:00.000Z" }, updatedAt: "2026-01-12T09:00:00.000Z" });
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
    // Paused is said by the badge, not as Queued; its reason is the line under it.
    expect(within(row("2. Designer")).getByText("Paused")).toBeInTheDocument();
    expect(within(row("2. Designer")).queryByText("Queued")).not.toBeInTheDocument();
    expect(within(row("2. Designer")).getByText(/^Your AI credits ran out/)).toBeInTheDocument();
    expect(within(row("2. Designer")).queryByText(/Credits used/)).not.toBeInTheDocument();
    expect(within(row("3. Social manager")).getByText("This didn't work this time. Run it again.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Run task 3. Social manager again" }));
    expect(await within(row("3. Social manager")).findByText("Needs review")).toBeInTheDocument();
    expect(within(row("3. Social manager")).getByText("Credits used: 5")).toBeInTheDocument();
    // The paused one can be run again too, without waiting: its credits may be back.
    expect(screen.getAllByRole("button", { name: /Run task/ }).map((b) => b.getAttribute("aria-label"))).toEqual(["Run task 2. Designer again"]);
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
  });

  it("says what asking and approving cost beside their buttons, with the credits left", async () => {
    mockApi({ [`GET ${base}`]: () => ok(none) });
    const empty = await renderWithRouter(<PlanPage workspaceId="w1" campaignId="k1" account={meAccount()} />, "/w/w1/campaigns/k1/plan");
    await screen.findByRole("heading", { level: 2, name: "No plan yet" });
    expect(screen.getByText(/^Asking for a plan uses credits\. The plan says what it used, and nothing starts until you approve it\./)).toHaveTextContent("820 credits left.");
    empty.unmount();
    mockApi({ [`GET ${base}`]: () => ok(draft) });
    await renderWithRouter(<PlanPage workspaceId="w1" campaignId="k1" account={meAccount()} />, "/w/w1/campaigns/k1/plan");
    await screen.findByRole("button", { name: "Approve the plan" });
    expect(screen.getByText(/^Approving starts the work and uses credits\. You see what each draft used, and nothing is posted or published until you approve it\./)).toHaveTextContent("820 credits left.");
  });

  it("once the campaign is created, says its posts are on the calendar and opens it; not before", async () => {
    const done = { ...approved, tasks: tasks.map((each) => ({ ...each, status: "approved" })) };
    let state = "preparing";
    mockApi({ [`GET ${base}`]: () => ok(done), "GET /v1/workspaces/w1/campaigns/k1": () => ok({ id: "k1", state }) });
    const before = await page();
    await screen.findByRole("heading", { level: 3, name: "1. Web designer" });
    await waitFor(() => expect(screen.queryByRole("link", { name: "Open the calendar" })).not.toBeInTheDocument());
    before.unmount();
    state = "created";
    await page();
    expect(await screen.findByRole("link", { name: "Open the calendar" })).toHaveAttribute("href", "/w/w1/calendar");
    expect(screen.getByText("Every task is approved, so this campaign is created: its posts are on your calendar.")).toBeInTheDocument();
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

  /** plan-and-tasks.md, The direction */
  it("shows the campaign's direction at the top of a draft, and saves what the person writes for it", async () => {
    const sent: object[] = [];
    mockApi({
      [`GET ${base}`]: () => ok({ ...draft, direction: "Warm and quiet.\nOne thing to get across: a gift that lasts." }),
      [`PUT ${base}/direction`]: async (request) => {
        const body = (await request.json()) as { direction: string };
        sent.push(body);
        return ok({ ...draft, direction: body.direction });
      },
    });
    await page();
    const direction = await screen.findByRole("region", { name: "Direction" });
    expect(within(direction).getByText(/^Warm and quiet\.\s+One thing to get across: a gift that lasts\.$/)).toBeInTheDocument();
    // It stands above the tasks.
    expect(direction.compareDocumentPosition(screen.getByRole("list", { name: "Tasks" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(within(direction).getByRole("button", { name: "Edit" }));
    // One thing is edited at a time: the tasks, approving and asking again wait.
    expect(screen.getByRole("button", { name: "Edit task 1. Web designer" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Approve the plan" })).toBeDisabled();
    const field = within(direction).getByLabelText("The campaign's direction");
    expect(field).toHaveValue("Warm and quiet.\nOne thing to get across: a gift that lasts.");
    expect(field).toHaveAttribute("maxlength", "600");
    expect(within(direction).getByText(/^The look, the feeling and the one thing to get across, up to 600 characters\./)).toBeInTheDocument();
    // Cancel leaves it as it was.
    fireEvent.change(field, { target: { value: "Loud" } });
    fireEvent.click(within(direction).getByRole("button", { name: "Cancel" }));
    expect(within(direction).getByText(/^Warm and quiet\./)).toBeInTheDocument();
    expect(sent).toEqual([]);

    fireEvent.click(within(direction).getByRole("button", { name: "Edit" }));
    fireEvent.change(within(direction).getByLabelText("The campaign's direction"), { target: { value: "  Bright and playful.  " } });
    fireEvent.click(within(direction).getByRole("button", { name: "Done" }));
    // Saved: the summary is locked again, with what the API answered.
    await waitFor(() => expect(within(screen.getByRole("region", { name: "Direction" })).getByText("Bright and playful.")).toBeInTheDocument());
    expect(sent).toEqual([{ direction: "Bright and playful." }]);
    expect(screen.queryByLabelText("The campaign's direction")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit task 1. Web designer" })).toBeEnabled();
  });

  /** plan-and-tasks.md, The look */
  it("says the campaign's look, on an approved plan too, and changes it with the direction on a draft", async () => {
    const sent: object[] = [];
    mockApi({
      [`GET ${base}`]: () => ok({ ...draft, direction: "Warm", style: "festive" }),
      [`PUT ${base}/direction`]: async (request) => {
        const body = (await request.json()) as { direction: string; style: string };
        sent.push(body);
        return ok({ ...draft, ...body });
      },
    });
    await page();
    const direction = () => screen.getByRole("region", { name: "Direction" });
    expect(await screen.findByText("Festive")).toBeInTheDocument();
    fireEvent.click(within(direction()).getByRole("button", { name: "Edit" }));
    fireEvent.keyDown(within(direction()).getByRole("combobox", { name: "Look" }), { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: /^Retro film/ }));
    fireEvent.click(within(direction()).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(within(direction()).getByText("Retro film")).toBeInTheDocument());
    expect(sent).toEqual([{ direction: "Warm", style: "retro" }]);
  });

  it("a draft with no direction offers to write one, and emptying one clears it; a refusal is said in the form", async () => {
    const sent: object[] = [];
    let refuse = false;
    mockApi({
      [`GET ${base}`]: () => ok(draft),
      [`PUT ${base}/direction`]: async (request) => {
        const body = (await request.json()) as { direction: string };
        sent.push(body);
        return refuse ? apiError(403, "forbidden") : ok({ ...draft, direction: body.direction });
      },
    });
    await page();
    const direction = () => screen.getByRole("region", { name: "Direction" });
    expect(await screen.findByText("No direction yet. Write one, and everything made for this campaign follows it.")).toBeInTheDocument();
    expect(within(direction()).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    fireEvent.click(within(direction()).getByRole("button", { name: "Write one" }));
    fireEvent.change(within(direction()).getByLabelText("The campaign's direction"), { target: { value: "Calm and warm" } });
    fireEvent.click(within(direction()).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(within(direction()).getByText("Calm and warm")).toBeInTheDocument());

    // Emptied: it is cleared, and the next plan writes one anew.
    fireEvent.click(within(direction()).getByRole("button", { name: "Edit" }));
    fireEvent.change(within(direction()).getByLabelText("The campaign's direction"), { target: { value: " " } });
    fireEvent.click(within(direction()).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(within(direction()).getByRole("button", { name: "Write one" })).toBeInTheDocument());
    expect(sent).toEqual([{ direction: "Calm and warm" }, { direction: "" }]);

    refuse = true;
    fireEvent.click(within(direction()).getByRole("button", { name: "Write one" }));
    fireEvent.change(within(direction()).getByLabelText("The campaign's direction"), { target: { value: "Bold" } });
    fireEvent.click(within(direction()).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(within(direction()).getByText("You don't have access to this.")).toBeInTheDocument());
    // What was written stays, to try again.
    expect(within(direction()).getByLabelText("The campaign's direction")).toHaveValue("Bold");
  });

  it("an approved plan shows its direction read only, and none where none was decided", async () => {
    mockApi({ [`GET ${base}`]: () => ok({ ...approved, direction: "Warm and quiet." }) });
    const withOne = await page();
    const direction = await screen.findByRole("region", { name: "Direction" });
    expect(within(direction).getByText("Warm and quiet.")).toBeInTheDocument();
    expect(within(direction).queryByRole("button")).not.toBeInTheDocument();
    withOne.unmount();

    mockApi({ [`GET ${base}`]: () => ok(approved) });
    await page();
    await screen.findByRole("heading", { level: 3, name: "1. Web designer" });
    expect(screen.queryByRole("region", { name: "Direction" })).not.toBeInTheDocument();
    expect(screen.queryByText(/No direction yet/)).not.toBeInTheDocument();
  });

  /** plan-and-tasks.md, Briefs */
  it("a line shows what was decided for it; after approval it is still shown, and nothing of the plan can be edited", async () => {
    const withBriefs = [{ ...tasks[0], brief: PAGE }, { ...tasks[1], brief: PICTURES }, tasks[2]];
    mockApi({ [`GET ${base}`]: () => ok({ ...draft, direction: "Warm and quiet.", tasks: withBriefs }), [`POST ${base}/approve`]: () => ok({ ...approved, direction: "Warm and quiet.", tasks: withBriefs.map((each) => ({ ...each, status: "queued" })) }) });
    await page();
    const decided = (name: string) => within(row(name)).getByRole("region", { name: `What was decided for ${name}` });
    await screen.findByRole("heading", { level: 3, name: "1. Web designer" });
    expect(within(decided("1. Web designer")).getByText("What it is for:").parentElement).toHaveTextContent("What it is for: Sell the gift sets");
    expect(within(within(decided("1. Web designer")).getByRole("list", { name: "Sections" })).getAllByRole("listitem").map((each) => each.textContent)).toEqual(["1.A hero with the offer", "2.The three sets"]);
    expect(Array.from(within(decided("2. Designer")).getByRole("list", { name: "Pictures" }).children).map((each) => each.textContent)).toEqual(["1.The tote on a shelfProduct: Classic tote · Square"]);
    // A task with nothing decided says nothing of it.
    expect(within(row("3. Social manager")).queryByRole("region")).not.toBeInTheDocument();
    expect(within(row("3. Social manager")).queryByText("What was decided")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Approve the plan" }));
    expect(await within(row("2. Designer")).findByText("Queued")).toBeInTheDocument();
    expect(within(decided("2. Designer")).getByText("The tote on a shelf")).toBeInTheDocument();
    expect(within(decided("1. Web designer")).getByText("Sell the gift sets")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit|Write one|Remove|Add a|Approve the plan|Ask again/ })).not.toBeInTheDocument();
  });

  it("editing what was decided for a line sends its text and its brief, cleaned; a brief left untouched is not sent", async () => {
    const sent: object[] = [];
    let now: { tasks: Array<{ what?: string; brief?: object | null } | undefined> } = { ...draft, tasks: [tasks[0], { ...tasks[1], brief: PICTURES }, tasks[2]] };
    mockApi({
      [`GET ${base}`]: () => ok(now),
      [`PUT ${base}/tasks/t2`]: async (request) => {
        const body = (await request.json()) as { what: string; brief?: object };
        sent.push(body);
        now = { ...now, tasks: [tasks[0], { ...tasks[1], what: body.what, brief: body.brief ?? now.tasks[1]!.brief }, tasks[2]] };
        return ok(now);
      },
    });
    await page();
    const save = () => fireEvent.click(screen.getAllByRole("button", { name: "Done" }).at(-1)!);

    // Only the text is changed: the brief stays as it is, and is not sent.
    fireEvent.click(await screen.findByRole("button", { name: "Edit task 2. Designer" }));
    const fields = screen.getByRole("group", { name: "What was decided" });
    expect(within(fields).getByText("You decide what each piece is. How it is composed, lit, moved and worded is your team's craft.")).toBeInTheDocument();
    expect(Array.from(within(fields).getByRole("list", { name: "Pictures" }).children).map((each) => each.textContent)).toEqual(["1The tote on a shelfProduct: Classic tote · Square · Photos: 1"]);
    fireEvent.change(screen.getByLabelText("What to make"), { target: { value: "A banner and a square" } });
    save();
    expect(await within(row("2. Designer")).findByText("A banner and a square")).toBeInTheDocument();
    expect(sent).toEqual([{ what: "A banner and a square" }]);

    // A picture reworded and given another format, and one added and left empty: the empty one is left out.
    fireEvent.click(screen.getByRole("button", { name: "Edit task 2. Designer" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit picture 1" }));
    const first = screen.getByRole("group", { name: "Picture 1" });
    expect(within(first).getByLabelText("What it shows")).toHaveAttribute("maxlength", "200");
    fireEvent.change(within(first).getByLabelText("What it shows"), { target: { value: "The tote on an oak shelf" } });
    expect(within(within(first).getByRole("radiogroup", { name: "Format" })).getByRole("radio", { name: "Square" })).toBeChecked();
    fireEvent.click(within(first).getByRole("radio", { name: "Wide" }));
    fireEvent.click(within(first).getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a picture" }));
    expect(screen.getByRole("group", { name: "Picture 2" })).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Picture 2" })).getByRole("radio", { name: "Your team chooses" })).toBeChecked();
    save();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual({ what: "A banner and a square", brief: { pictures: [{ shows: "The tote on an oak shelf", products: [{ name: "Classic tote", photos: ["p1"] }], format: "wide" }] } });
    expect(await within(row("2. Designer")).findByText("The tote on an oak shelf")).toBeInTheDocument();
    expect(within(row("2. Designer")).getByText("Product: Classic tote · Wide")).toBeInTheDocument();

    // Every picture taken out: the brief is cleared, sent as an empty one.
    fireEvent.click(screen.getByRole("button", { name: "Edit task 2. Designer" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove picture 1" }));
    save();
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[2]).toEqual({ what: "A banner and a square", brief: {} });
  });

  it("a video's storyboard on a line may start from the Designer's pictures, and one that cannot be made is said before it is sent", async () => {
    const sent: object[] = [];
    const first = { kind: "picture", fileId: null, picture: 1, line: "" };
    const plan = { ...draft, tasks: [tasks[1], task("t4", "video", "A short video of the banner", { waitsForId: "t2", brief: { video: { shape: "tall", loop: false, note: "", scenes: [first] } } })] };
    mockApi({
      [`GET ${base}`]: () => ok(plan),
      [`PUT ${base}/tasks/t4`]: async (request) => {
        sent.push((await request.json()) as object);
        return ok(plan);
      },
    });
    await page();
    // The line says its storyboard: its shape, and the scene by the picture it waits for.
    await screen.findByRole("heading", { level: 3, name: "2. Videographer" });
    const decided = within(row("2. Videographer")).getByRole("region", { name: "What was decided for 2. Videographer" });
    expect(within(decided).getByText("Tall · Scenes: 1")).toBeInTheDocument();
    expect(within(decided).getByText("The Designer's picture 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit task 2. Videographer" }));
    const save = () => fireEvent.click(screen.getAllByRole("button", { name: "Done" }).at(-1)!);
    // A product scene with no photo of the product cannot be made.
    fireEvent.click(screen.getByRole("button", { name: "Add a product scene" }));
    save();
    expect(await screen.findByText("A product scene has no photo of the product. Add one, or remove the scene.")).toBeInTheDocument();
    expect(sent).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Remove scene 2" }));
    expect(screen.queryByText(/^A product scene has no photo/)).not.toBeInTheDocument();

    // Another of the Designer's pictures: made before the video starts, so it needs no file yet.
    fireEvent.click(screen.getByRole("button", { name: "Add one of the Designer's pictures" }));
    fireEvent.click(screen.getByRole("switch", { name: "A loop" }));
    save();
    await waitFor(() => expect(sent).toEqual([{ what: "A short video of the banner", brief: { video: { shape: "tall", loop: true, note: "", scenes: [first, { ...first, picture: 2 }], sound: { music: { on: false, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: false, end: { on: false, items: [], text: "", productId: null, discountId: null, language: null } } } } }]));
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => ok({ ...approved, direction: "دافي وهادي", tasks: [approved.tasks[0], { ...approved.tasks[1], brief: PICTURES }, approved.tasks[2]] }) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "الخطة" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "2. المصمم" })).toBeInTheDocument();
    expect(screen.getByText("مستنية مهمة تانية")).toBeInTheDocument();
    // The direction at the top, and what was decided under its line.
    expect(within(screen.getByRole("region", { name: "الاتجاه" })).getByText("دافي وهادي")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "اللي اتقرر للمهمة 2. المصمم" })).getByText("المنتج: Classic tote · مربعة")).toBeInTheDocument();
    cleanup();
    mockApi({ [`GET ${base}`]: () => ok({ ...approved, tasks: [{ ...tasks[0], status: "failed", error: "failed", credits: 7 }] }) });
    await page();
    expect(await screen.findByText("ما نجحتش المرة دي. شغّلها تاني.")).toBeInTheDocument();
    expect(screen.getByText(/الرصيد المستخدم: /)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "شغّل المهمة 1. مصمم الموقع تاني" })).toBeInTheDocument();
  });
});
