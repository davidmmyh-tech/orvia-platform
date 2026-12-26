import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { NeedsYou } from "./needs-you";
import { TeamNow } from "./team-now";

const TASKS = "GET /v1/workspaces/w1/team/tasks";
const TEAM = "GET /v1/workspaces/w1/team";
const task = (taskId: string, role: string, status = "in_review") => ({ taskId, role, campaignId: "k1", campaignTitle: "Winter launch", chatId: "c1", approvedAutomatically: false, make: null, sourceFileIds: [], cleanFileIds: [], videoFrom: null, scenes: null, sceneFileId: null, faceFileIds: [], full: false, what: `Work ${taskId}`, status, error: null, changeNote: null, changePicture: null, draft: null, updatedAt: "2026-01-12T09:00:00.000Z" });
const NONE = { inReview: 0, working: 0, queued: 0, waiting: 0, failed: 0 };

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

/** workspace-home.md, Waiting for you */
describe("NeedsYou", () => {
  it("loads, says when it failed, and tries again", async () => {
    let fail = true;
    mockApi({ [TASKS]: () => (fail ? apiError(500, "internal_error") : ok({ items: [], needsYou: 0 })) });
    await renderWithRouter(<NeedsYou workspaceId="w1" />, "/w/w1");
    expect(await screen.findByText(/What waits for you did not load\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Nothing waits for you right now.")).toBeInTheDocument();
  });

  it("lists the first few to review, counts the rest, and opens a review in place", async () => {
    const items = ["t1", "t2", "t3", "t4", "t5", "t6"].map((id) => task(id, "web"));
    const requests = mockApi({ [TASKS]: () => ok({ items, needsYou: 7 }), [`${TASKS}/t1`]: () => ok(task("t1", "web")) });
    await renderWithRouter(<NeedsYou workspaceId="w1" />, "/w/w1");
    const section = await screen.findByRole("region", { name: "Waiting for you" });
    expect(await within(section).findAllByRole("button", { name: /^Work t/ })).toHaveLength(5);
    expect(within(section).getByText("7 waiting")).toBeInTheDocument();
    expect(within(section).getByText("And 2 more")).toBeInTheDocument();
    expect(new URL(requests[0]!.url).searchParams.get("group")).toBe("needs_you");
    fireEvent.click(within(section).getByRole("button", { name: /Work t1/ }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("lists what waits elsewhere as counted rows that lead to their pages, counted with the tasks; rows with nothing are left out", async () => {
    mockApi({ [TASKS]: () => ok({ items: [task("t1", "web")], needsYou: 1 }) });
    const others = [
      { id: "products", role: "store" as const, text: "Products your Store manager prepared, for you to review", count: 2, to: "/w/$workspaceId/products" },
      { id: "proposal", role: "web" as const, text: "A proposal for your store's site", count: 0, to: "/w/$workspaceId/website/editor" },
      { id: "pages", role: "web" as const, text: "Draft pages your team wrote, for you to publish", count: 1, to: "/w/$workspaceId/website/pages" },
    ];
    await renderWithRouter(<NeedsYou workspaceId="w1" others={others} />, "/w/w1");
    const section = await screen.findByRole("region", { name: "Waiting for you" });
    expect(await within(section).findByText("4 waiting")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: /Products your Store manager prepared/ })).toHaveAttribute("href", "/w/w1/products");
    expect(within(section).getByRole("link", { name: /Draft pages your team wrote/ })).toHaveAttribute("href", "/w/w1/website/pages");
    expect(within(section).queryByRole("link", { name: /A proposal/ })).not.toBeInTheDocument();
  });

  it("is not empty while something waits elsewhere, and still says it when the tasks did not load", async () => {
    const others = [{ id: "products", role: "store" as const, text: "Products to review", count: 2, to: "/w/$workspaceId/products" }];
    mockApi({ [TASKS]: () => ok({ items: [], needsYou: 0 }) });
    const none = await renderWithRouter(<NeedsYou workspaceId="w1" others={others} />, "/w/w1");
    expect(await screen.findByRole("link", { name: /Products to review/ })).toBeInTheDocument();
    expect(screen.queryByText("Nothing waits for you right now.")).not.toBeInTheDocument();
    expect(screen.getByText("2 waiting")).toBeInTheDocument();
    none.unmount();
    mockApi({ [TASKS]: () => apiError(500, "internal_error") });
    await renderWithRouter(<NeedsYou workspaceId="w1" others={others} />, "/w/w1");
    expect(await screen.findByText(/What waits for you did not load\./, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Products to review/ })).toBeInTheDocument();
  });
});

/** workspace-home.md, Your team now */
describe("TeamNow", () => {
  it("shows where each role's tasks are, and who has nothing in hand", async () => {
    mockApi({ [TEAM]: () => ok({ roles: [{ id: "web", team: "marketing", abilities: [], tasks: { ...NONE, inReview: 2, working: 1 }, autoApprove: null }, { id: "designer", team: "marketing", abilities: [], tasks: NONE, autoApprove: null }] }) });
    await renderWithRouter(<TeamNow workspaceId="w1" />, "/w/w1");
    const web = (await screen.findByText("Web designer")).closest("li")!;
    expect(web).toHaveTextContent("2 to review");
    expect(web).toHaveTextContent("Working on 1");
    expect(screen.getByText("Designer").closest("li")).toHaveTextContent("Nothing in hand");
  });

  it("says when the team did not load", async () => {
    mockApi({ [TEAM]: () => apiError(500, "internal_error") });
    await renderWithRouter(<TeamNow workspaceId="w1" />, "/w/w1");
    expect(await screen.findByText(/Your team did not load\./, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
