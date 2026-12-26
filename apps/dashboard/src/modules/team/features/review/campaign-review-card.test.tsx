import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { CampaignReviewCard } from "./campaign-review-card";

const BASE = "/v1/workspaces/w1/campaigns/k1";
const TASKS = "/v1/workspaces/w1/team/tasks";
const line = (id: string, status: string | null) => ({ id, role: "social", what: `Posts ${id}`, products: [], waitsForId: null, brief: null, status, error: null, credits: 0 });
const plan = (status: string, tasks: object[]) => ({ id: "plan-1", status, direction: "Fresh and light", tasks, credits: 3, askedByName: "Test Owner", approvedAt: null, approvedByName: null });
async function card(shown: object, state = "in_progress", more: Parameters<typeof mockApi>[0] = {}) {
  const requests = mockApi({
    "GET /v1/me": () => apiError(401, "unauthenticated"),
    [`GET ${BASE}`]: () => ok({ id: "k1", title: "Spring sale", state }),
    [`GET ${BASE}/plan`]: () => ok(shown),
    [`GET ${TASKS}`]: () => ok({ items: [], needsYou: 0 }),
    ...more,
  });
  const view = await renderWithRouter(<CampaignReviewCard workspaceId="w1" campaignId="k1" />, "/w/w1");
  return { requests, ...view };
}

/** ai-and-chat.md, Reviewing in the chat */
describe("CampaignReviewCard", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("a draft plan is approved here, or sent back with a note; its lines past three are counted", async () => {
    const approve = vi.fn(() => ok(plan("approved", [line("1", "queued")])));
    await card(plan("draft", ["1", "2", "3", "4", "5"].map((id) => line(id, null))), "planning", { [`POST ${BASE}/plan/approve`]: approve });
    const article = await screen.findByRole("article", { name: "Spring sale" });
    expect(within(within(article).getByRole("list")).getAllByRole("listitem")).toHaveLength(4);
    expect(within(article).getByText("And 2 more tasks")).toBeInTheDocument();
    fireEvent.click(within(article).getByRole("button", { name: "Ask for changes: Spring sale" }));
    expect(within(article).getByLabelText("What should change?")).toBeInTheDocument();
    fireEvent.click(within(article).getByRole("button", { name: "Cancel" }));
    fireEvent.click(within(article).getByRole("button", { name: "Approve: Spring sale" }));
    expect(await screen.findByText("Being made: 1")).toBeInTheDocument();
    expect(approve).toHaveBeenCalledOnce();
  });

  it("many drafts are one card: the counts, three of them in place, and Review all to the campaign's page", async () => {
    await card(plan("approved", [...["1", "2", "3", "4", "5"].map((id) => line(id, "in_review")), line("6", "working"), line("7", "approved")]));
    expect(await screen.findByText("Waiting for you: 5")).toBeInTheDocument();
    expect(screen.getByText("Being made: 1")).toBeInTheDocument();
    expect(screen.getByText("Approved: 1 of 7")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Posts/ })).toHaveLength(3);
    expect(screen.getByRole("link", { name: "Review all 5" })).toHaveAttribute("href", "/w/w1/campaigns/k1");
    expect(screen.getByText("2 more wait for you there")).toBeInTheDocument();
  });

  it("a chat that led to no plan yet shows nothing; one deleted since says so", async () => {
    const { container, unmount } = await card({ ...plan("none", []), id: null });
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
    unmount();
    await card(plan("draft", []), "planning", { [`GET ${BASE}/plan`]: () => apiError(404, "not_found"), [`GET ${BASE}`]: () => apiError(404, "not_found") });
    expect(await screen.findByText(/^This is no longer here/)).toBeInTheDocument();
  });
});
