import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { catalog, category, product, summary, text } from "../../shared/test-fixtures";
import { ProductsPage } from "./products.page";

const BASE = "/v1/workspaces/w1/catalog";
const page = (items: unknown[], nextCursor: string | null = null) => ok({ items, nextCursor });
const links = {
  productLink: (id: string, label: string) => <a href={`/products/${id}`}>{label}</a>,
  settingsLink: (label: string) => <a href="/settings">{label}</a>,
  websiteLink: (label: string) => <a href="/website">{label}</a>,
};
const show = (onCreated = vi.fn()) => renderWithApp(<ProductsPage workspaceId="w1" {...links} onCreated={onCreated} />);

describe("ProductsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : ok(catalog)), [`GET ${BASE}/categories`]: () => ok([]), [`GET ${BASE}/products`]: () => page([summary]) });
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading your products…");
    expect(await screen.findByText(/We couldn't load your products\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Test product 1" })).toBeInTheDocument();
  });

  it("says what to do first when the store has no address", async () => {
    mockApi({ [`GET ${BASE}`]: () => apiError(409, "store_not_set_up") });
    show();
    expect(await screen.findByText("Your store needs an address before it can have products.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Set up your website" })).toHaveAttribute("href", "/website");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("offers the first product in an empty store, with no currency to choose first", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok({ ...catalog, products: 0 }), [`GET ${BASE}/categories`]: () => ok([]), [`GET ${BASE}/products`]: () => page([]) });
    show();
    expect(await screen.findByText("No products yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add your first product" })).toBeInTheDocument();
    expect(screen.queryByText("Choose your store's currency before you price a product.")).not.toBeInTheDocument();
    // Nothing to narrow yet.
    expect(screen.queryByLabelText("Search")).not.toBeInTheDocument();
  });

  it("lists products with their state, price and stock, and more on asking", async () => {
    const second = { ...summary, id: "p2", title: text("Test product 2"), state: "published", priceFrom: 5000, priceTo: 9000, variants: 4, stock: 2, low: true };
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok(catalog),
      [`GET ${BASE}/categories`]: () => ok([category]),
      [`GET ${BASE}/products`]: (request) => (new URL(request.url).searchParams.get("cursor") ? page([second]) : page([summary], "next-1")),
    });
    show();
    const first = (await screen.findByRole("link", { name: "Test product 1" })).closest("tr")!;
    expect(within(first).getByLabelText("Status: Ready")).toBeInTheDocument();
    expect(within(first).getByText(/120\.50/)).toBeInTheDocument();
    expect(within(first).getByText("7")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    const row = (await screen.findByRole("link", { name: "Test product 2" })).closest("tr")!;
    expect(within(row).getByLabelText("Status: On your store")).toBeInTheDocument();
    expect(within(row).getByText(/50\.00 to .*90\.00/)).toBeInTheDocument();
    expect(within(row).getByText("Low")).toBeInTheDocument();
    expect(requests.some((request) => new URL(request.url).searchParams.get("cursor") === "next-1")).toBe(true);
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });

  it("exports the products as a file, and says when it could not", async () => {
    let fail = true;
    const save = vi.fn(() => "blob:test");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: save, revokeObjectURL: vi.fn() }));
    mockApi({
      [`GET ${BASE}`]: () => ok(catalog),
      [`GET ${BASE}/categories`]: () => ok([]),
      [`GET ${BASE}/products`]: () => page([summary]),
      [`GET ${BASE}/products/export`]: () => (fail ? apiError(500, "internal_error") : new Response("product_id", { headers: { "Content-Type": "text/csv" } })),
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Export products" }));
    expect(await screen.findByText(/We couldn't export your products\./)).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByText(/We couldn't export your products\./)).not.toBeInTheDocument());
  });

  it("narrows by words and by low stock, and offers to clear what matches nothing", async () => {
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok(catalog),
      [`GET ${BASE}/categories`]: () => ok([]),
      [`GET ${BASE}/products`]: (request) => (new URL(request.url).searchParams.size === 0 ? page([summary]) : page([])),
    });
    show();
    await screen.findByRole("link", { name: "Test product 1" });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: " shirt " } });
    fireEvent.click(screen.getByLabelText("Low stock only"));
    expect(await screen.findByText("No products match these filters")).toBeInTheDocument();
    // The words are asked for once typing has stopped, trimmed.
    await waitFor(() => {
      const asked = new URL(requests.at(-1)!.url).searchParams;
      expect([asked.get("q"), asked.get("low")]).toEqual(["shirt", "true"]);
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("link", { name: "Test product 1" })).toBeInTheDocument();
    expect(screen.getByLabelText("Search")).toHaveValue("");
  });

  it("adds a product by its name and opens its page", async () => {
    const onCreated = vi.fn();
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok(catalog),
      [`GET ${BASE}/categories`]: () => ok([]),
      [`GET ${BASE}/products`]: () => page([]),
      [`POST ${BASE}/products`]: () => ok({ ...product, id: "p9" }, 201),
    });
    show(onCreated);
    fireEvent.click(await screen.findByRole("button", { name: "Add a product" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    expect(await within(dialog).findByText("Give the product a name in at least one language.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Name in English"), { target: { value: "Test product 9" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("p9"));
    const sent = requests.find((request) => request.method === "POST")!;
    expect(await sent.json()).toEqual({ title: { en: "Test product 9", ar: "" } });
  });

  it("deletes a product from its row after a confirmation; one the API keeps says why and stays", async () => {
    let gone = false;
    let refuse = true;
    mockApi({
      [`GET ${BASE}`]: () => ok(catalog),
      [`GET ${BASE}/categories`]: () => ok([]),
      [`GET ${BASE}/products`]: () => page(gone ? [] : [summary]),
      [`DELETE ${BASE}/products/${summary.id}`]: () => {
        if (refuse) return apiError(403, "forbidden");
        gone = true;
        return { status: 204 };
      },
    });
    show();
    const name = within(await screen.findByRole("rowheader")).getByRole("link").textContent!;
    fireEvent.click(screen.getByRole("button", { name: `Delete ${name}` }));
    const dialog = await screen.findByRole("dialog", { name: `Delete ${name}?` });
    // Cancel changes nothing.
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: `Delete ${name}` }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete for good" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toBeInTheDocument();
    // Behind the dialog, the product is still in the list.
    expect(screen.getByRole("link", { name, hidden: true })).toBeInTheDocument();
    refuse = false;
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete for good" })).toBeEnabled());
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete for good" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole("link", { name })).not.toBeInTheDocument());
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => ok(catalog), [`GET ${BASE}/categories`]: () => ok([]), [`GET ${BASE}/products`]: () => page([summary]) });
    show();
    expect(await screen.findByRole("link", { name: "منتج تجريبي 1" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "المنتجات" })).toBeInTheDocument();
    expect(screen.getByLabelText("الحالة: جاهز")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
