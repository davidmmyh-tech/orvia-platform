import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { RoleHistoryPage } from "./role-history.page";

const outputs = "/v1/workspaces/w1/team/roles/copywriter/outputs";
const draft = { version: 2, text: "Give warmth this winter.", fileId: null, preview: false, pictures: [], createdAt: "2026-01-12T09:00:00.000Z" };
const task = (taskId: string, what: string, status: string, extra: object = {}) => ({ taskId, role: "copywriter", campaignId: "c1", campaignTitle: "Winter launch", what, status, error: null, changeNote: null, make: null, sourceFileIds: [], cleanFileIds: [], full: false, changePicture: null, draft, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });
const page = (roleId = "copywriter") => renderWithRouter(<RoleHistoryPage workspaceId="w1" roleId={roleId} />, `/w/w1/team/${roleId}/work`);

describe("RoleHistoryPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("lists every task of the role with where it stands; only a draft in review can be decided", async () => {
    const requests = mockApi({
      [`GET ${outputs}`]: () =>
        ok({ outputs: [task("t1", "A landing page", "in_review"), task("t2", "An email", "waiting", { draft: null }), task("t3", "An ad", "queued", { draft: null, error: "credits_exhausted" }), task("t4", "A product text", "approved")] }),
    });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "The Copywriter's work history" })).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "The Copywriter's work history" });
    expect(within(list).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["A landing page", "An email", "An ad", "A product text"]);
    expect(within(list).getByText("No draft yet. It starts once the task before it is approved.")).toBeInTheDocument();
    expect(within(list).getByText("No draft yet. Your Copywriter is getting to it.")).toBeInTheDocument();
    expect(within(list).getByText(/Paused: your AI credits ran out/)).toBeInTheDocument();
    expect(within(list).getAllByText(/Draft 2 · Jan 12, 2026/)).toHaveLength(2);
    expect(within(list).getAllByRole("button", { name: /^Approve/ })).toHaveLength(1);
    // Every task, not only what waits for review.
    expect(new URL(requests[0]!.url).searchParams.get("status")).toBeNull();
    expect(screen.getByRole("link", { name: "Back to your team" })).toHaveAttribute("href", "/w/w1/team");
  });

  it("says what brings work here when there is none", async () => {
    mockApi({ [`GET ${outputs}`]: () => ok({ outputs: [] }) });
    await page();
    expect(await screen.findByText(/When a campaign's plan gives the Copywriter a task/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open campaigns" })).toHaveAttribute("href", "/w/w1/campaigns");
  });

  it("says when it did not load and reads it again; a role that does not exist is said plainly", async () => {
    let fail = true;
    mockApi({ [`GET ${outputs}`]: () => (fail ? apiError(403, "forbidden") : ok({ outputs: [] })), "GET /v1/workspaces/w1/team/roles/analyst/outputs": () => apiError(404, "not_found") });
    const first = await page();
    expect(await screen.findByText("The work did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/When a campaign's plan gives/)).toBeInTheDocument();
    first.unmount();
    await page("analyst");
    expect(await screen.findByText("There is no such role on your team.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("an empty history of the role that leads the campaign chats says where its work is, once the API has said it leads", async () => {
    mockApi({
      "GET /v1/workspaces/w1/team/roles/strategist/outputs": () => ok({ outputs: [] }),
      "GET /v1/workspaces/w1/team": () => ok({ roles: [{ id: "strategist", team: "marketing", abilities: ["lead_chat", "talk"], tasks: { inReview: 0, working: 0, queued: 0, waiting: 0, failed: 0 } }] }),
    });
    await page("strategist");
    expect(await screen.findByText("Your Strategist leads each campaign's chat and writes its plan. Open a campaign to see them.")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${outputs}`]: () => ok({ outputs: [task("t1", "صفحة هبوط", "in_review")] }) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "سجل عمل كاتب المحتوى" })).toBeInTheDocument();
    expect(screen.getByText("بحاجة إلى مراجعة")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^وافق/ })).toBeInTheDocument();
  });
});
