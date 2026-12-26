import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { CampaignWork } from "./campaign-work";

const PLAN = "GET /v1/workspaces/w1/campaigns/k1/plan";
const TASKS = "GET /v1/workspaces/w1/team/tasks";
const line = (id: string, role: string, status: string | null) => ({ id, role, what: `Work ${id}`, products: [], waitsForId: null, status, error: null, credits: 0 });
const plan = (status: "none" | "draft" | "approved", tasks: object[] = []) => ok({ id: status === "none" ? null : "p1", status, tasks, credits: 2, askedByName: "Test Owner", approvedAt: null, approvedByName: null });
const task = (taskId: string, role: string, status: string, extra: object = {}) => ({ taskId, role, campaignId: "k1", campaignTitle: "Winter launch", chatId: "c1", approvedAutomatically: false, make: null, shape: null, sourceFileIds: [], cleanFileIds: [], videoFrom: null, scenes: null, sceneFileId: null, faceFileIds: [], full: false, what: `Work ${taskId}`, status, error: null, changeNote: null, changePicture: null, draft: null, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });
/** The campaign's tasks as the API groups them: each group is its own answer. */
const groups = (by: { needs_you?: object[]; working?: object[]; done?: object[] }, needsYou = by.needs_you?.length ?? 0) => (request: Request) => {
  const query = new URL(request.url).searchParams;
  return ok({ items: by[query.get("group") as keyof typeof by] ?? [], needsYou });
};

const section = () => renderWithRouter(<CampaignWork workspaceId="w1" campaignId="k1" />, "/w/w1/campaigns/k1");

/** ai-and-chat.md, Campaigns; plan-and-tasks.md, Tasks */
describe("CampaignWork", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("an approved plan: how many tasks wait, are being made and are done, as the API groups them, and the rows of the first two", async () => {
    const requests = mockApi({
      [PLAN]: () => plan("approved", [line("t1", "social", "in_review"), line("t2", "designer", "working"), line("t3", "web", "approved")]),
      [TASKS]: groups({ needs_you: [task("t1", "social", "in_review")], working: [task("t2", "designer", "working")], done: [task("t3", "web", "approved")] }),
    });
    await section();
    expect(await screen.findByRole("heading", { level: 2, name: "The work" })).toBeInTheDocument();
    expect(within(await screen.findByRole("group", { name: "Waiting for you" })).getByText("1")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Being made" })).getByText("1")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Done" })).getByText("1")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Waiting for you" })).getByRole("button", { name: /Work t1/ })).toHaveTextContent("Needs review");
    expect(within(screen.getByRole("list", { name: "Being made" })).getByRole("button", { name: /Work t2/ })).toHaveTextContent("Working");
    // What is done is counted here and listed on the plan, one click away.
    expect(screen.queryByText("Work t3")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Every task, on the plan" })).toHaveAttribute("href", "/w/w1/campaigns/k1/plan");
    // Only this campaign's tasks are asked for, a group at a time.
    const asked = requests.filter((r) => new URL(r.url).pathname.endsWith("/team/tasks")).map((r) => new URL(r.url).searchParams);
    expect([...new Set(asked.map((query) => query.get("group")))].sort()).toEqual(["done", "needs_you", "working"]);
    expect(asked.every((query) => query.get("campaignId") === "k1")).toBe(true);
  });

  it("the count that waits is the API's own, and a paused task says why", async () => {
    mockApi({
      [PLAN]: () => plan("approved", [line("t1", "designer", "queued")]),
      [TASKS]: groups({ needs_you: [task("t1", "designer", "queued", { error: "credits_exhausted" })] }, 7),
    });
    await section();
    expect(within(await screen.findByRole("group", { name: "Waiting for you" })).getByText("7")).toBeInTheDocument();
    const row = screen.getByRole("button", { name: /Work t1/ });
    expect(within(row).getByText("Paused")).toBeInTheDocument();
    expect(within(row).getByText(/^Your AI credits ran out/)).toBeInTheDocument();
  });

  it("a row opens its review in place", async () => {
    mockApi({
      [PLAN]: () => plan("approved", [line("t1", "web", "in_review")]),
      [TASKS]: groups({ needs_you: [task("t1", "web", "in_review")] }),
      "GET /v1/workspaces/w1/team/tasks/t1": () => ok(task("t1", "web", "in_review")),
    });
    await section();
    fireEvent.click(await screen.findByRole("button", { name: /Work t1/ }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("with everything done, says nothing waits or is being made", async () => {
    mockApi({ [PLAN]: () => plan("approved", [line("t1", "web", "approved")]), [TASKS]: groups({ done: [task("t1", "web", "approved")] }) });
    await section();
    expect(await screen.findByText("Nothing waits for you and nothing is being made right now.")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Done" })).getByText("1")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("with no plan yet, says so with the way to ask for one, and asks for no tasks", async () => {
    const requests = mockApi({ [PLAN]: () => plan("none") });
    await section();
    expect(await screen.findByText("No plan yet")).toBeInTheDocument();
    expect(screen.getByText(/starts from a plan you approve/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the plan" })).toHaveAttribute("href", "/w/w1/campaigns/k1/plan");
    expect(requests.some((r) => new URL(r.url).pathname.endsWith("/team/tasks"))).toBe(false);
  });

  it("a draft plan waits for approval, with how many tasks it has", async () => {
    mockApi({ [PLAN]: () => plan("draft", [line("t1", "social", null), line("t2", "designer", null)]) });
    await section();
    expect(await screen.findByText("The plan waits for your approval")).toBeInTheDocument();
    expect(screen.getByText("It has 2 tasks. Nothing is made until you approve it.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Review the plan" })).toHaveAttribute("href", "/w/w1/campaigns/k1/plan");
  });

  it("shows a loader first; a plan that did not load says so and is read again", async () => {
    let fail = true;
    mockApi({ [PLAN]: () => (fail ? apiError(403, "forbidden") : plan("none")) });
    await section();
    expect(screen.getByRole("status")).toHaveTextContent("Getting the work");
    expect(await screen.findByText(/The plan did not load\./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No plan yet")).toBeInTheDocument();
  });

  it("tasks that did not load say so and are read again", async () => {
    let fail = true;
    const answer = groups({ working: [task("t2", "designer", "working")] });
    mockApi({ [PLAN]: () => plan("approved", [line("t2", "designer", "working")]), [TASKS]: (request) => (fail ? apiError(403, "forbidden") : answer(request)) });
    await section();
    expect(await screen.findByText(/The tasks did not load\./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /Work t2/ })).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [PLAN]: () => plan("approved", [line("t1", "social", "in_review")]), [TASKS]: groups({ needs_you: [task("t1", "social", "in_review")] }) });
    await section();
    expect(await screen.findByRole("heading", { level: 2, name: "الشغل" })).toBeInTheDocument();
    expect(await screen.findByRole("group", { name: "مستنياك" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "كل المهام، في الخطة" })).toBeInTheDocument();
  });
});
