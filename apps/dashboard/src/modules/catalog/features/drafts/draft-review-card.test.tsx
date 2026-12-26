import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import type { ProductDraft } from "../../shared/catalog.service";
import { catalog, category, product, spec } from "../../shared/test-fixtures";
import { DraftReviewCard } from "./draft-review-card";

const BASE = "/v1/workspaces/w1/catalog";
const running: ProductDraft = { id: "d1", productId: null, words: "A test bag, 250 EGP", status: "working", error: null, group: null, decision: null, approves: null, chatId: "c1", proposal: null, missing: [], credits: 0, createdAt: "2027-01-20T10:00:00.000Z", finishedAt: null };
const ready: ProductDraft = {
  ...running,
  status: "done",
  decision: "open",
  approves: "new_product",
  credits: 3,
  missing: ["stock"],
  proposal: { title: { en: "Test bag", ar: "" }, description: { en: "A test description.", ar: "" }, slug: "test-bag", category: { id: null, name: { en: "Test bags", ar: "" } }, specs: [], options: [], price: 25000, stock: null, pictures: [] },
};
async function card(first: ProductDraft, more: Parameters<typeof mockApi>[0] = {}) {
  let now: ProductDraft | null = first;
  const requests = mockApi({
    "GET /v1/me": () => apiError(401, "unauthenticated"),
    [`GET ${BASE}`]: () => ok(catalog),
    [`GET ${BASE}/drafts`]: () => ok({ items: now ? [now] : [] }),
    [`GET ${BASE}/categories`]: () => ok([category]),
    [`GET ${BASE}/specs`]: () => ok([spec]),
    ...more,
  });
  await renderWithRouter(<DraftReviewCard workspaceId="w1" draftId="d1" />, "/w/w1");
  return { requests, move: (next: ProductDraft | null) => (now = next) };
}

/** ai-and-chat.md, Reviewing in the chat; commerce/store-manager.md */
describe("DraftReviewCard", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the product, says approving saves a draft and never publishes, and approves it whole", async () => {
    let sent: unknown;
    let move: (next: null) => void = () => undefined;
    const shown = await card(ready, {
      [`POST ${BASE}/drafts/d1/approve`]: async (request) => {
        sent = await request.json();
        move(null);
        return ok(product);
      },
      [`GET ${BASE}/drafts/d1`]: () => ok({ ...ready, decision: "applied", approves: null, productId: "p1" }),
    });
    move = shown.move;
    const article = await screen.findByRole("article", { name: "Test bag" });
    expect(within(article).getByText("Approving saves it as a draft product. It is not published: you publish it from its own page.")).toBeInTheDocument();
    expect(within(article).getByText("It also adds to your store: Test bags.")).toBeInTheDocument();
    expect(within(article).getByText("A test description.")).toBeInTheDocument();
    fireEvent.click(within(article).getByRole("button", { name: "Approve: Test bag" }));
    expect(await screen.findByText("Saved to your products. Approving never publishes a product by itself.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open: Test bag" })).toHaveAttribute("href", "/w/w1/products/p1");
    expect(sent).toEqual(expect.objectContaining({}));
  });

  it("a product already on the store: says shoppers see it as soon as it is approved", async () => {
    await card({ ...ready, productId: "p1", approves: "changes_public_product" });
    expect(await screen.findByText("This product is on your store: shoppers see these changes as soon as you approve.")).toBeInTheDocument();
  });

  it("changes go to the part chosen, in the person's words, and the card shows it being made", async () => {
    let sent: unknown;
    let move: (next: ProductDraft) => void = () => undefined;
    const shown = await card(ready, {
      [`POST ${BASE}/drafts/d1/redo`]: async (request) => {
        sent = await request.json();
        const next = { ...ready, status: "queued" as const, group: "texts" as const };
        move(next);
        return ok(next);
      },
    });
    move = shown.move;
    fireEvent.click(await screen.findByRole("button", { name: "Ask for changes: Test bag" }));
    expect(screen.getByRole("combobox", { name: "Which part?" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("What should change?"), { target: { value: "A warmer description" } });
    fireEvent.click(screen.getByRole("button", { name: "Send back" }));
    expect(await screen.findByText("It comes back to this card when it is ready.")).toBeInTheDocument();
    expect(sent).toEqual({ group: "texts", note: "A warmer description" });
  });

  it("answered by someone else meanwhile: the refusal is not the last word, the card reads how it stands", async () => {
    let move: (next: null) => void = () => undefined;
    const shown = await card(ready, {
      [`POST ${BASE}/drafts/d1/approve`]: () => {
        move(null);
        return apiError(409, "draft_decided");
      },
      [`GET ${BASE}/drafts/d1`]: () => ok({ ...ready, decision: "discarded", approves: null }),
    });
    move = shown.move;
    fireEvent.click(await screen.findByRole("button", { name: "Approve: Test bag" }));
    expect(await screen.findByText("You discarded this. Nothing in your store changed.")).toBeInTheDocument();
  });

  it("failed: says why, and can be discarded", async () => {
    const shown = await card({ ...running, status: "failed", error: "credits_exhausted" }, { [`POST ${BASE}/drafts/d1/discard`]: () => ({ status: 204 }) });
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Discard/ }));
    await waitFor(() => expect(shown.requests.some((each) => each.url.endsWith("/discard"))).toBe(true));
  });
});
