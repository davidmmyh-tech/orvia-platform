import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { Catalog, Category, Spec } from "../../shared/catalog.service";
import { catalog, category, spec, text } from "../../shared/test-fixtures";
import { CatalogSettingsPage } from "./settings.page";

const BASE = "/v1/workspaces/w1/catalog";
const show = () => renderWithApp(<CatalogSettingsPage workspaceId="w1" back={(label) => <a href="/products">{label}</a>} websiteLink={(label) => <a href="/website">{label}</a>} />);
const part = (name: string) => within(screen.getByRole("region", { name }));

describe("CatalogSettingsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again, and what to do first with no address", async () => {
    let reply = () => apiError(500, "internal_error");
    mockApi({ [`GET ${BASE}`]: () => reply(), [`GET ${BASE}/categories`]: () => ok([]), [`GET ${BASE}/specs`]: () => ok([]) });
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(await screen.findByText(/We couldn't load the catalog's settings\./, {}, { timeout: 5000 })).toBeInTheDocument();
    reply = () => apiError(409, "store_not_set_up");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Your store needs an address before it can have products.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Set up your website" })).toBeInTheDocument();
  });

  it("opens the currency at once in a store that has none, with the suggested one, and saves it", async () => {
    let shown: Catalog = { ...catalog, currency: null, currencyOpen: true, lowStock: null, products: 0 };
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok(shown),
      [`GET ${BASE}/categories`]: () => ok([]),
      [`GET ${BASE}/specs`]: () => ok([]),
      [`PUT ${BASE}`]: async (request) => ok((shown = { ...shown, ...(await request.json()) })),
    });
    show();
    const store = part(await screen.findByRole("heading", { name: "Currency and stock" }).then(() => "Currency and stock"));
    expect(store.getByRole("combobox", { name: "Currency" })).toHaveTextContent("Egyptian Pound (EGP)");
    // Nothing to go back to before a currency is chosen.
    expect(store.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
    fireEvent.change(store.getByLabelText("Low stock at"), { target: { value: "2.5" } });
    fireEvent.click(store.getByRole("button", { name: "Done" }));
    expect(await store.findByText("Enter a whole number.")).toBeInTheDocument();
    fireEvent.change(store.getByLabelText("Low stock at"), { target: { value: "5" } });
    fireEvent.click(store.getByRole("button", { name: "Done" }));
    expect(await store.findByText("Egyptian Pound (EGP)")).toBeInTheDocument();
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({ currency: "EGP", lowStock: 5, textInAll: false });
    expect(store.getByText("5")).toBeInTheDocument();
    expect(store.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    // The list of every currency makes this the slowest page test here: its own limit, not a retry.
  }, 20_000);

  it("shows a member the store's settings without offering to change them, and a fixed currency as fixed", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok({ ...catalog, canManage: false }), [`GET ${BASE}/categories`]: () => ok([]), [`GET ${BASE}/specs`]: () => ok([]) });
    show();
    const store = part(await screen.findByRole("heading", { name: "Currency and stock" }).then(() => "Currency and stock"));
    expect(store.getByText("The account's owner or an admin changes these.")).toBeInTheDocument();
    expect(store.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    // Categories and specs are anyone's in the workspace.
    expect(await part("Categories").findByText("No categories yet. Add one to group your products.")).toBeInTheDocument();
    expect(part("Categories").getByRole("button", { name: "Add a category" })).toBeEnabled();
    expect(await part("Specs").findByText("No specs yet. Add one, like Material.")).toBeInTheDocument();
  });

  it("adds, reorders and removes categories", async () => {
    let list: Category[] = [category];
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok(catalog),
      [`GET ${BASE}/categories`]: () => ok(list),
      [`GET ${BASE}/specs`]: () => ok([]),
      [`POST ${BASE}/categories`]: async (request) => {
        const added = { id: "c2", slug: "c2", name: { en: "", ar: "", ...(await request.json()).name }, products: 0 };
        list = [...list, added];
        return ok(added, 201);
      },
      [`PUT ${BASE}/categories/order`]: async (request) => {
        const { ids } = await request.json();
        list = ids.map((id: string) => list.find((one) => one.id === id)!);
        return ok(list);
      },
      [`DELETE ${BASE}/categories/c1`]: () => {
        list = list.filter((one) => one.id !== "c1");
        return { status: 204 };
      },
    });
    show();
    const categories = part(await screen.findByText("Test category 1").then(() => "Categories"));
    expect(categories.getByText("1 products")).toBeInTheDocument();
    fireEvent.click(categories.getByRole("button", { name: "Add a category" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await dialog.findByText("Fill this in.")).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText("Name in English"), { target: { value: "Test category 2" } });
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await categories.findByText("Test category 2")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(categories.getByRole("button", { name: "Move Test category 2 up" }));
    await waitFor(() => expect(categories.getAllByRole("listitem")[0]).toHaveTextContent("Test category 2"));
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({ ids: ["c2", "c1"] });
    fireEvent.click(categories.getByRole("button", { name: "Remove Test category 1" }));
    await waitFor(() => expect(categories.queryByText("Test category 1")).not.toBeInTheDocument());
  });

  it("adds a spec that is a choice, with its choices and the mark for shoppers", async () => {
    let list: Spec[] = [spec];
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok(catalog),
      [`GET ${BASE}/categories`]: () => ok([]),
      [`GET ${BASE}/specs`]: () => ok(list),
      [`POST ${BASE}/specs`]: async (request) => {
        const body = await request.json();
        const added: Spec = { id: "s2", name: text(body.name.en), type: body.type, choices: body.choices.map((choice: { label: { en: string } }, at: number) => ({ id: `x${String(at)}`, label: text(choice.label.en) })), filterable: body.filterable };
        list = [...list, added];
        return ok(added, 201);
      },
    });
    show();
    const specs = part(await screen.findByText("Material").then(() => "Specs"));
    expect(specs.getByText("Text")).toBeInTheDocument();
    fireEvent.click(specs.getByRole("button", { name: "Add a spec" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Name in English"), { target: { value: "Fit" } });
    // A text has no choices to give.
    expect(dialog.queryByRole("button", { name: "Add a choice" })).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole("combobox", { name: "Kind" }));
    fireEvent.click(await screen.findByRole("option", { name: "Choice from a list" }));
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await dialog.findByText("Add at least one choice.")).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Add a choice" }));
    fireEvent.change(dialog.getByLabelText("Choice 1 in English"), { target: { value: "Slim" } });
    fireEvent.click(dialog.getByLabelText("Let shoppers narrow your products by this"));
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await specs.findByText("Fit")).toBeInTheDocument();
    expect(specs.getByText("Shoppers can filter")).toBeInTheDocument();
    expect(await requests.find((request) => request.method === "POST")!.json()).toEqual({ name: text("Fit"), type: "choice", choices: [{ label: text("Slim") }], filterable: true });
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => ok(catalog), [`GET ${BASE}/categories`]: () => ok([category]), [`GET ${BASE}/specs`]: () => ok([spec]) });
    show();
    expect(await screen.findByText("فئة تجريبية 1")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "إعدادات المنتجات" })).toBeInTheDocument();
    expect(screen.getByText("الخامة")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
