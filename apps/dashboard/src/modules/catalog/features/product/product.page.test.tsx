import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { Product } from "../../shared/catalog.service";
import { catalog, category, product, spec, text, variant } from "../../shared/test-fixtures";
import { ProductPage } from "./product.page";

const BASE = "/v1/workspaces/w1/catalog";
const AT = `${BASE}/products/p1`;
const refused = (field: string, rule: string) => ({ status: 400, body: { errorCode: "validation_failed", message: "validation_failed", requestId: "test-request-1", details: [{ field, rule }] } });
const reads = (shown: () => Product, more: Parameters<typeof mockApi>[0] = {}) =>
  mockApi({ [`GET ${BASE}`]: () => ok(catalog), [`GET ${AT}`]: () => ok(shown()), [`GET ${BASE}/categories`]: () => ok([category]), [`GET ${BASE}/specs`]: () => ok([spec]), [`GET ${BASE}/products`]: () => ok({ items: [], nextCursor: null }), ...more });
const show = (handlers: { onCopied?: (id: string) => void; onDeleted?: () => void } = {}) =>
  renderWithApp(
    <ProductPage
      workspaceId="w1"
      productId="p1"
      leftBytes={null}
      back={(label) => <a href="/products">{label}</a>}
      settingsLink={(label) => <a href="/settings">{label}</a>}
      websiteLink={(label) => <a href="/website">{label}</a>}
      onCopied={handlers.onCopied ?? vi.fn()}
      onDeleted={handlers.onDeleted ?? vi.fn()}
    />,
  );
const part = (name: string) => screen.getByRole("region", { name });

describe("ProductPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again", async () => {
    let fail = true;
    reads(() => product, { [`GET ${AT}`]: () => (fail ? apiError(500, "internal_error") : ok(product)) });
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading the product…");
    expect(await screen.findByText(/We couldn't load this product\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Test product 1" })).toBeInTheDocument();
  });

  it("says a product that is gone is gone, with the way back", async () => {
    reads(() => product, { [`GET ${AT}`]: () => apiError(404, "not_found") });
    show();
    expect(await screen.findByText("This product no longer exists.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All products" })).toHaveAttribute("href", "/products");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("names what a draft still needs and does not offer to publish it", async () => {
    reads(() => ({ ...product, state: "draft", missing: ["price", "stock"], variants: [{ ...variant, price: null, cost: null, keeps: null, stock: null }] }));
    show();
    expect(await screen.findByLabelText("Status: Draft")).toBeInTheDocument();
    expect(screen.getByText("a price on every variant")).toBeInTheDocument();
    expect(screen.getByText("a stock number on every variant")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
  });

  it("publishes a ready product, and says why when the API refuses", async () => {
    let shown: Product = product;
    let refuse = true;
    reads(() => shown, {
      [`POST ${AT}/publish`]: () => {
        if (refuse) return apiError(409, "product_not_ready");
        shown = { ...product, state: "published" };
        return ok(shown);
      },
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This product is missing something it needs before it can go on your store.");
    refuse = false;
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByLabelText("Status: On your store")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take off the store" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
  });

  it("changes a variant's price, cost and stock in whole minor units, and shows what is kept", async () => {
    let shown: Product = product;
    const requests = reads(() => shown, {
      [`PATCH ${AT}/variants/v1`]: async (request) => {
        const body = await request.json();
        if (body.sku === "TAKEN") return refused("sku", "taken");
        shown = { ...product, variants: [{ ...variant, ...body, keeps: body.salePrice - body.cost }] };
        return ok(shown);
      },
    });
    show();
    const prices = within(await screen.findByRole("region", { name: "Price and stock" }));
    expect(prices.getByText(/120\.50/)).toBeInTheDocument();
    expect(prices.getByText(/80\.50/)).toBeInTheDocument();
    fireEvent.click(prices.getByRole("button", { name: "Edit This product" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText("Price (EGP)")).toHaveValue("120.50");
    fireEvent.change(dialog.getByLabelText("Discounted price (EGP)"), { target: { value: "130" } });
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await dialog.findByText("The discounted price must be lower than the price.")).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText("Discounted price (EGP)"), { target: { value: "99.9" } });
    fireEvent.change(dialog.getByLabelText("In stock"), { target: { value: "12" } });
    fireEvent.change(dialog.getByLabelText("SKU"), { target: { value: "TAKEN" } });
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await dialog.findByText("Another variant in your store has this SKU.")).toBeInTheDocument();
    // What was typed stays; the corrected form is sent whole.
    expect(dialog.getByLabelText("In stock")).toHaveValue("12");
    fireEvent.change(dialog.getByLabelText("SKU"), { target: { value: "TEST-2" } });
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await requests.filter((request) => request.method === "PATCH").at(-1)!.json()).toEqual({ price: 12050, salePrice: 9990, cost: 4000, sku: "TEST-2", pictureFileId: null, stock: 12 });
    expect(prices.getByText(/99\.90/)).toBeInTheDocument();
    expect(prices.getByText(/59\.90/)).toBeInTheDocument();
  });

  it("adds an option by sending the whole set, and keeps the dialog open on a refusal", async () => {
    let shown: Product = product;
    let refuse = true;
    const requests = reads(() => shown, {
      [`PUT ${AT}/options`]: async (request) => {
        if (refuse) return refused("options", "too_many_variants");
        const body = await request.json();
        shown = { ...product, options: [{ id: "o1", name: text(body.options[0].name.en), values: [{ id: "x1", label: text("Red") }] }], variants: [{ ...variant, values: [{ optionId: "o1", valueId: "x1" }] }] };
        return ok(shown);
      },
    });
    show();
    const options = within(await screen.findByRole("region", { name: "Options" }));
    expect(options.getByText("No options: this product is sold as one item.")).toBeInTheDocument();
    fireEvent.click(options.getByRole("button", { name: "Add an option" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect((await dialog.findAllByText("Fill this in.")).length).toBeGreaterThan(0);
    fireEvent.change(dialog.getByLabelText("Option name in English"), { target: { value: "Colour" } });
    fireEvent.change(dialog.getByLabelText("Value 1 in English"), { target: { value: "Red" } });
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await dialog.findByText(/That would make more than 100 variants\./)).toBeInTheDocument();
    refuse = false;
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // A first option makes every combination: there was only one variant to keep.
    expect(await requests.filter((request) => request.method === "PUT").at(-1)!.json()).toEqual({ options: [{ name: text("Colour"), values: [{ label: text("Red") }] }], allCombinations: true });
    expect(options.getByText("Colour")).toBeInTheDocument();
    expect(within(part("Price and stock")).getByRole("rowheader", { name: "Red" })).toBeInTheDocument();
  });

  it("ticks a category at once, fills in a spec and adds a question for the shopper", async () => {
    let shown: Product = product;
    const requests = reads(() => shown, {
      [`PATCH ${AT}`]: async (request) => ok((shown = { ...shown, ...(await request.json()) })),
      [`PUT ${AT}/specs`]: async (request) => ok((shown = { ...shown, specs: (await request.json()).specs.map((value: object) => ({ text: null, number: null, choiceId: null, ...value })) })),
      [`PUT ${AT}/buyer-fields`]: async (request) => ok((shown = { ...shown, buyerFields: (await request.json()).fields.map((field: object, at: number) => ({ id: `f${String(at)}`, ...field })) })),
    });
    show();
    fireEvent.click(await screen.findByRole("checkbox", { name: "Test category 1" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Test category 1" })).toBeChecked());
    expect(await requests.find((request) => request.method === "PATCH")!.json()).toEqual({ categoryIds: ["c1"] });

    const specs = within(part("Specs"));
    fireEvent.click(specs.getByRole("button", { name: "Edit" }));
    fireEvent.change(specs.getByLabelText("Material (English)"), { target: { value: "Test cotton" } });
    fireEvent.click(specs.getByRole("button", { name: "Done" }));
    expect(await specs.findByText("Test cotton")).toBeInTheDocument();
    expect(specs.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();

    const questions = within(part("Questions for the shopper"));
    fireEvent.click(questions.getByRole("button", { name: "Add a question" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Question in English"), { target: { value: "Engraving text" } });
    fireEvent.click(dialog.getByLabelText("The shopper must answer"));
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await questions.findByText("Engraving text")).toBeInTheDocument();
    expect(questions.getByText("Required")).toBeInTheDocument();
    expect(await requests.filter((request) => request.method === "PUT").at(-1)!.json()).toEqual({ fields: [{ label: text("Engraving text"), required: true, maxLength: 120 }] });
  });

  it("reads an archived product without offering to change it, and deletes only after asking", async () => {
    const onDeleted = vi.fn();
    reads(() => ({ ...product, archived: true }), { [`DELETE ${AT}`]: () => ({ status: 204 }) });
    show({ onDeleted });
    expect(await screen.findByLabelText("Status: Archived")).toBeInTheDocument();
    expect(screen.getByText(/This product is archived/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restore" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add pictures" })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Test category 1" })).toBeDisabled();
    fireEvent.pointerDown(screen.getByRole("button", { name: "More actions" }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/deleted for good/)).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Delete for good" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    reads(() => product);
    show();
    expect(await screen.findByRole("heading", { name: "منتج تجريبي 1" })).toBeInTheDocument();
    expect(screen.getByLabelText("الحالة: جاهز")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "السعر والمخزون" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "فئة تجريبية 1" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
