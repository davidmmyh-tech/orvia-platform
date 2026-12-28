import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ReviewHold, ReviewPlaceProvider } from "@/lib/review/review-place";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { CampaignReviewCard } from "./campaign-review-card";

const BASE = "/v1/workspaces/w1/campaigns/k1";
const TASKS = "/v1/workspaces/w1/team/tasks";
const line = (id: string, status: string | null) => ({ id, role: "social", what: `Posts ${id}`, products: [], waitsForId: null, brief: null, status, error: null, credits: 0 });
const plan = (status: string, tasks: object[]) => ({ id: "plan-1", status, direction: "Fresh and light", tasks, credits: 3, askedByName: "Test Owner", approvedAt: null, approvedByName: null });
async function card(shown: object, state = "in_progress", more: Parameters<typeof mockApi>[0] = {}, holds: Record<string, ReviewHold> = {}, led: { to: string } | null = null) {
  const show = vi.fn();
  const requests = mockApi({
    "GET /v1/me": () => apiError(401, "unauthenticated"),
    [`GET ${BASE}`]: () => ok({ id: "k1", title: "Spring sale", state }),
    [`GET ${BASE}/plan`]: () => ok(shown),
    [`GET ${TASKS}`]: () => ok({ items: [], needsYou: 0 }),
    ...more,
  });
  const view = await renderWithRouter(
    <ReviewPlaceProvider value={{ hold: (id) => holds[id] ?? null, show, led }}>
      <CampaignReviewCard workspaceId="w1" campaignId="k1" />
    </ReviewPlaceProvider>,
    "/w/w1",
  );
  return { requests, show, ...view };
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

  it("led to from “Review”, the first draft that is ready is open, not one that stopped or that a newer card would replace", async () => {
    await card(plan("approved", [line("1", "failed"), line("2", "in_review"), line("3", "in_review")]), "in_progress", {}, { "2": { why: "changing", by: "p2" } }, { to: "k1" });
    expect(await screen.findByRole("button", { name: /Posts 3/ })).toHaveAttribute("aria-expanded", "true");
    for (const other of [/Posts 1/, /Posts 2/]) expect(screen.getByRole("button", { name: other })).toHaveAttribute("aria-expanded", "false");
  });

  it("led to another card, or to none, it stays folded; its tasks' dates are said as days", async () => {
    await card(plan("approved", [{ ...line("1", "in_review"), what: "A post, 2026-12-31 at 19:00" }]), "in_progress", {}, {}, { to: "k2" });
    expect(await screen.findByRole("button", { name: /A post, Thursday, December 31 at 7:00/ })).toHaveAttribute("aria-expanded", "false");
  });

  it("a task that was cancelled is not counted: nothing waits for it, and it is not being made", async () => {
    await card(plan("approved", [line("1", "in_review"), line("2", "approved"), line("3", "cancelled")]));
    expect(await screen.findByText("Waiting for you: 1")).toBeInTheDocument();
    expect(screen.getByText("Being made: 0")).toBeInTheDocument();
    expect(screen.getByText("Approved: 1 of 2")).toBeInTheDocument();
  });

  /** ai-and-chat.md, When a card is outdated */
  describe("once something was said after it", () => {
    it("a draft plan a newer card would write again: outdated, with no Approve, and the way to that card", async () => {
      const { show } = await card(plan("draft", [line("1", null)]), "planning", {}, { k1: { why: "changing", by: "p2" } });
      const article = await screen.findByRole("article", { name: "Spring sale" });
      expect(within(article).getByText("Outdated")).toBeInTheDocument();
      expect(within(article).queryByRole("button", { name: /^(Approve|Ask for changes)/ })).not.toBeInTheDocument();
      fireEvent.click(within(article).getByRole("button", { name: "See the newer one" }));
      expect(show).toHaveBeenCalledWith("p2");
    });

    it("while the last message is answered, the plan's Approve waits in its place", async () => {
      await card(plan("draft", [line("1", null)]), "planning", {}, { k1: { why: "answering" } });
      expect(await screen.findByRole("button", { name: "Approve: Spring sale" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Ask for changes: Spring sale" })).toBeEnabled();
      expect(screen.getByText("Waiting for the reply to the last message, as it may change this.")).toBeInTheDocument();
    });

    it("one task a newer card would replace is outdated in its row; the others are as they were", async () => {
      await card(plan("approved", [line("1", "in_review"), line("2", "in_review")]), "in_progress", {}, { "1": { why: "changing", by: "p2" } });
      const [first, second] = await screen.findAllByRole("button", { name: /Posts/ });
      expect(first).toHaveTextContent("Outdated");
      expect(first).not.toHaveTextContent("Needs review");
      expect(second).toHaveTextContent("Needs review");
    });
  });

  it("a chat that led to no plan yet shows nothing; one deleted since says so", async () => {
    const { container, unmount } = await card({ ...plan("none", []), id: null });
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
    unmount();
    await card(plan("draft", []), "planning", { [`GET ${BASE}/plan`]: () => apiError(404, "not_found"), [`GET ${BASE}`]: () => apiError(404, "not_found") });
    expect(await screen.findByText(/^This is no longer here/)).toBeInTheDocument();
  });
});
