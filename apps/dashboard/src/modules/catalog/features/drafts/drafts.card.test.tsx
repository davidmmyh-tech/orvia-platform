import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { Toaster } from "@orvistra/ui/ui/sonner";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { ProductDraft } from "../../shared/catalog.service";
import { catalog, category, product, spec } from "../../shared/test-fixtures";
import { DraftsCard } from "./drafts.card";

const BASE = "/v1/workspaces/w1/catalog";

const running: ProductDraft = { id: "d1", productId: null, words: "A test bag, two sizes, 250 EGP", status: "working", error: null, group: null, decision: null, approves: null, chatId: null, proposal: null, missing: [], product: null, credits: 0, createdAt: "2027-01-20T10:00:00.000Z", finishedAt: null };
const ready: ProductDraft = {
  ...running,
  id: "d2",
  status: "done",
  decision: "open",
  credits: 3,
  missing: ["stock", "picture"],
  finishedAt: "2027-01-20T10:01:00.000Z",
  proposal: {
    title: { en: "Test bag", ar: "حقيبة تجريبية" },
    description: { en: "A test description.", ar: "" },
    slug: "test-bag",
    category: { id: null, name: { en: "Test bags", ar: "" } },
    specs: [
      { specId: "s1", key: null, name: null, type: null, text: { en: "Leather", ar: "" }, number: null, choiceId: null },
      { specId: null, key: "new-1", name: { en: "Lining", ar: "" }, type: "text", text: { en: "Cotton", ar: "" }, number: null, choiceId: null },
    ],
    options: [{ name: { en: "Size", ar: "" }, values: [{ en: "Small", ar: "" }, { en: "Large", ar: "" }] }],
    price: 25000,
    stock: null,
    pictures: [],
  },
};
const failed: ProductDraft = { ...running, id: "d3", words: "", status: "failed", error: "credits_exhausted" };

const reads = (drafts: () => ReturnType<typeof ok>) => ({
  [`GET ${BASE}`]: () => ok(catalog),
  [`GET ${BASE}/drafts`]: drafts,
  [`GET ${BASE}/categories`]: () => ok([category]),
  [`GET ${BASE}/specs`]: () => ok([spec]),
});
const show = (onApproved = vi.fn(), productId?: string) =>
  renderWithApp(
    <>
      <Toaster dir="ltr" closeLabel="Close" regionLabel="Notices" />
      <DraftsCard workspaceId="w1" productId={productId} leftBytes={null} onApproved={onApproved} />
    </>,
  );

describe("DraftsCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again, then only the way to ask when there is nothing", async () => {
    let fail = true;
    mockApi(reads(() => (fail ? apiError(500, "internal_error") : ok({ items: [] }))));
    show();
    expect(await screen.findByRole("status")).toHaveTextContent("Loading your Store manager's work…");
    expect(await screen.findByText(/We couldn't load your Store manager's work\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Add products with your team" })).toBeEnabled();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("says what each draft is waiting for: being prepared, your review, or why it failed", async () => {
    let items = [running, ready, failed];
    const requests = mockApi({
      ...reads(() => ok({ items })),
      [`POST ${BASE}/drafts/d3/discard`]: () => {
        items = [running, ready];
        return { status: 204 };
      },
    });
    show();
    const rows = await screen.findAllByRole("listitem");
    expect(within(rows[0]!).getByRole("status")).toHaveTextContent("Your Store manager is preparing this…");
    expect(within(rows[1]!).getByText("Ready for you to review.")).toBeInTheDocument();
    expect(within(rows[1]!).getByRole("button", { name: /^Review / })).toBeInTheDocument();
    expect(within(rows[2]!).getByRole("alert")).toHaveTextContent("You have no AI credits left, so this was not prepared.");
    expect(within(rows[2]!).getByText("From its pictures")).toBeInTheDocument();
    fireEvent.click(within(rows[2]!).getByRole("button", { name: "Put away From its pictures" }));
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
    expect(requests.some((request) => request.method === "POST" && request.url.endsWith("/drafts/d3/discard"))).toBe(true);
  });

  it("asks for products one entry at a time, and sends each as its own ask", async () => {
    let items: ProductDraft[] = [];
    const requests = mockApi({
      ...reads(() => ok({ items })),
      [`POST ${BASE}/drafts`]: () => {
        items = [running];
        return ok({ items }, 201);
      },
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Add products with your team" }));
    const dialog = await screen.findByRole("dialog");
    // A new product needs words or a picture.
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(await within(dialog).findByText("Say what the product is, or add a picture of it.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("What is this product?"), { target: { value: " A test bag, two sizes, 250 EGP " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    fireEvent.click(await within(dialog).findByRole("button", { name: "Add another product" }));
    expect(within(dialog).getByText("Product 1")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("What is this product?"), { target: { value: "A test scarf" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    fireEvent.click(await within(dialog).findByRole("button", { name: "Ask your Store manager" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const sent = requests.find((request) => request.method === "POST")!;
    expect(await sent.json()).toEqual({ items: [{ words: "A test bag, two sizes, 250 EGP" }, { words: "A test scarf" }] });
    expect(await screen.findByText("Your Store manager is preparing this…")).toBeInTheDocument();
  });

  it("keeps what was written when the request is refused", async () => {
    mockApi({ ...reads(() => ok({ items: [] })), [`POST ${BASE}/drafts`]: () => apiError(409, "product_draft_open") });
    show(vi.fn(), "p1");
    fireEvent.click(await screen.findByRole("button", { name: "Prepare this product" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("What is this product?"), { target: { value: "Make the name shorter" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Ask your Store manager" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("What is this product?")).toHaveValue("Make the name shorter");
  });

  it("shows the price and stock first, what is still missing, and approves without what was left out", async () => {
    const onApproved = vi.fn();
    const requests = mockApi({ ...reads(() => ok({ items: [ready] })), [`POST ${BASE}/drafts/d2/approve`]: () => ok({ ...product, id: "p9" }), [`GET ${BASE}/products`]: () => ok({ items: [], nextCursor: null }) });
    show(onApproved);
    fireEvent.click(await screen.findByRole("button", { name: /^Review / }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/250\.00/)).toBeInTheDocument();
    expect(within(dialog).getByText("None: you wrote no stock number")).toBeInTheDocument();
    expect(within(dialog).getByText(/After you approve, this product will still need: a stock number and a picture\./)).toBeInTheDocument();
    expect(within(dialog).getByText("Test bag")).toBeInTheDocument();
    // The store's own spec is named; the new one and the new category are marked and can be left out.
    expect(await within(dialog).findByText("Material")).toBeInTheDocument();
    expect(within(dialog).getAllByText("New")).toHaveLength(2);
    fireEvent.click(within(dialog).getByLabelText("Create Lining"));
    expect(within(dialog).getByText("Credits used so far: 3.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and add the product" }));
    await waitFor(() => expect(onApproved).toHaveBeenCalledWith("p9", true));
    // What happens next is said: it is with the products, and approving published nothing.
    expect(await screen.findByText("Added to your products")).toBeInTheDocument();
    expect(screen.getByText("It is not published yet. Publish it from its page when it is ready.")).toBeInTheDocument();
    const sent = requests.find((request) => request.url.endsWith("/approve"))!;
    expect(await sent.json()).toEqual({ withoutNewSpecs: ["new-1"] });
  });

  it("a product the store has: the review says what each number becomes, as the chat's card does", async () => {
    const changed: ProductDraft = { ...ready, productId: "p1", missing: [], product: { title: { en: "Test tote", ar: "" }, price: { from: 30000, effect: "set" }, stock: { from: 20, effect: null }, saleEnds: true } };
    mockApi(reads(() => ok({ items: [changed] })));
    show();
    fireEvent.click(await screen.findByRole("button", { name: /^Review / }));
    const dialog = await screen.findByRole("dialog");
    const fact = (label: string) => within(dialog).getByText(label, { selector: "dt" }).nextElementSibling;
    expect(fact("Price")).toHaveTextContent(/300\.00.*becomes.*250\.00/);
    expect(fact("Stock")).toHaveTextContent("20, no change");
    expect(within(dialog).getByText("Changed only when you wrote the number yourself. Nothing is worked out or guessed.")).toBeInTheDocument();
    expect(within(dialog).getByText(/takes off the product's discounted price/)).toBeInTheDocument();
  });

  it("asks for one part again with a note, and waits while it is made", async () => {
    let now: ProductDraft = ready;
    const requests = mockApi({
      ...reads(() => ok({ items: [now] })),
      [`POST ${BASE}/drafts/d2/redo`]: () => {
        now = { ...ready, status: "queued", group: "texts" };
        return ok(now);
      },
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: /^Review / }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Ask again: Name and description" }));
    fireEvent.change(within(dialog).getByLabelText("What should change?"), { target: { value: "Shorter name" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    expect(await within(dialog).findByText("Your Store manager is working on it…")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Approve and add the product" })).toBeDisabled();
    const sent = requests.find((request) => request.url.endsWith("/redo"))!;
    expect(await sent.json()).toEqual({ group: "texts", note: "Shorter name" });
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi(reads(() => ok({ items: [ready] })));
    show();
    expect(await screen.findByRole("heading", { name: "مدير متجرك" })).toBeInTheDocument();
    expect(await screen.findByText("جاهز عشان تراجعه.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^راجع / }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("حقيبة تجريبية")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "وافق وضيف المنتج" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
