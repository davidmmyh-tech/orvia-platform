import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ReviewHold, ReviewPlaceProvider } from "@/lib/review/review-place";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import type { ProductDraft } from "../../shared/catalog.service";
import { catalog, category, product, spec } from "../../shared/test-fixtures";
import { DraftReviewCard } from "./draft-review-card";

const BASE = "/v1/workspaces/w1/catalog";
const running: ProductDraft = { id: "d1", productId: null, words: "A test bag, 250 EGP", status: "working", error: null, group: null, decision: null, approves: null, chatId: "c1", proposal: null, missing: [], product: null, credits: 0, createdAt: "2027-01-20T10:00:00.000Z", finishedAt: null };
const ready: ProductDraft = {
  ...running,
  status: "done",
  decision: "open",
  approves: "new_product",
  credits: 3,
  missing: ["stock"],
  proposal: { title: { en: "Test bag", ar: "" }, description: { en: "A test description.", ar: "" }, slug: "test-bag", category: { id: null, name: { en: "Test bags", ar: "" } }, specs: [], options: [], price: 25000, stock: null, pictures: [] },
};
/** A draft of a product the store has: what it is now, and what approving does to its numbers. */
const existing = (numbers: Partial<NonNullable<ProductDraft["product"]>>, proposal: Partial<NonNullable<ProductDraft["proposal"]>> = {}): ProductDraft => ({
  ...ready,
  productId: "p1",
  approves: "changes_public_product",
  missing: [],
  product: { title: { en: "Test tote", ar: "" }, price: { from: 25000, effect: null }, stock: { from: 20, effect: null }, saleEnds: false, ...numbers },
  proposal: { ...ready.proposal!, title: { en: "", ar: "" }, category: null, price: null, stock: null, ...proposal },
});
/** The value of a row of the card's summary, by its label. */
const fact = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling as HTMLElement;

async function card(first: ProductDraft, more: Parameters<typeof mockApi>[0] = {}, holds: Record<string, ReviewHold> = {}) {
  const show = vi.fn();
  let now: ProductDraft | null = first;
  const requests = mockApi({
    "GET /v1/me": () => apiError(401, "unauthenticated"),
    [`GET ${BASE}`]: () => ok(catalog),
    [`GET ${BASE}/drafts`]: () => ok({ items: now ? [now] : [] }),
    [`GET ${BASE}/categories`]: () => ok([category]),
    [`GET ${BASE}/specs`]: () => ok([spec]),
    ...more,
  });
  await renderWithRouter(
    <ReviewPlaceProvider value={{ hold: (id) => holds[id] ?? null, show }}>
      <DraftReviewCard workspaceId="w1" draftId="d1" />
    </ReviewPlaceProvider>,
    "/w/w1",
  );
  return { requests, show, move: (next: ProductDraft | null) => (now = next) };
}

/** ai-and-chat.md, Reviewing in the chat; commerce/store-manager.md */
describe("DraftReviewCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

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

  /** commerce/store-manager.md, The price and the stock */
  describe("a product the store has: what its price and stock become", () => {
    it("is called by its own name, and says the old number and the new one", async () => {
      await card(existing({ price: { from: 25000, effect: "set" }, stock: { from: 20, effect: null } }, { price: 20000 }));
      expect(await screen.findByRole("article", { name: "Test tote" })).toBeInTheDocument();
      expect(fact("Price")).toHaveTextContent(/250\.00.*becomes.*200\.00/);
      // What does not change is said as it is, never as missing.
      expect(fact("Stock")).toHaveTextContent("20, no change");
      expect(screen.queryByText(/^None/)).not.toBeInTheDocument();
    });

    it("a first number has nothing to come from", async () => {
      await card(existing({ price: { from: null, effect: "set" }, stock: { from: null, effect: null } }, { price: 20000 }));
      await screen.findByRole("article", { name: "Test tote" });
      expect(fact("Price")).toHaveTextContent(/^EGP.200\.00$/);
      expect(fact("Stock")).toHaveTextContent("No change");
    });

    it("numbers the variants have of their own stay, and it says so before the person approves", async () => {
      await card(existing({ price: { from: null, effect: "kept" }, stock: { from: null, effect: "fills" } }, { price: 20000, stock: 5 }));
      await screen.findByRole("article", { name: "Test tote" });
      expect(fact("Price")).toHaveTextContent("No change: each variant has its own price. Change them on the product's page.");
      expect(fact("Price")).not.toHaveTextContent("200");
      expect(fact("Stock")).toHaveTextContent("5Only for the variants that have no stock number. The others keep theirs.");
    });

    it("a price at or under the discounted one takes that off, and it is said with what approving does", async () => {
      await card(existing({ price: { from: 25000, effect: "set" }, saleEnds: true }, { price: 20000 }));
      expect(await screen.findByText("It also takes off the product's discounted price, which is not lower than the new price.")).toBeInTheDocument();
    });

    it("in Arabic", async () => {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
      await card(existing({ price: { from: null, effect: "kept" } }, { price: 20000 }));
      expect(await screen.findByText("زي ما هو: كل نوع له سعره. غيّرهم من صفحة المنتج.")).toBeInTheDocument();
      expect(screen.getByText("20، زي ما هو")).toBeInTheDocument();
    });
  });

  /** ai-and-chat.md, When a card is outdated */
  it("a newer card would write it again: outdated, nothing to approve, and the way there; while a message is answered, Approve waits", async () => {
    const { show } = await card(ready, {}, { d1: { why: "changing", by: "p2" } });
    const article = await screen.findByRole("article", { name: "Test bag" });
    expect(within(article).getByText("Outdated")).toBeInTheDocument();
    for (const name of [/^Approve/, /^Ask for changes/, /^Discard/]) expect(within(article).queryByRole("button", { name })).not.toBeInTheDocument();
    expect(within(article).queryByText(/^Approving saves it/)).not.toBeInTheDocument();
    fireEvent.click(within(article).getByRole("button", { name: "See the newer one" }));
    expect(show).toHaveBeenCalledWith("p2");
  });

  it("while the last message is answered, Approve waits in its place", async () => {
    await card(ready, {}, { d1: { why: "answering" } });
    expect(await screen.findByRole("button", { name: "Approve: Test bag" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Discard: Test bag" })).toBeEnabled();
    expect(screen.getByText("Waiting for the reply to the last message, as it may change this.")).toBeInTheDocument();
  });

  it("a draft made again that failed is as it was, and says so", async () => {
    await card({ ...ready, error: "failed" });
    expect(await screen.findByRole("alert")).toHaveTextContent("It could not be made again; the draft is as it was.");
    expect(screen.getByRole("button", { name: "Approve: Test bag" })).toBeEnabled();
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
