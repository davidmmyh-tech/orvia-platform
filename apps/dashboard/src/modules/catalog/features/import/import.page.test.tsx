import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { catalog, text } from "../../shared/test-fixtures";
import { ImportPage } from "./import.page";

const BASE = "/v1/workspaces/w1/catalog";
const CHECK = `POST ${BASE}/import/check`;
const RUN = `POST ${BASE}/import`;
const reads = { [`GET ${BASE}`]: () => ok(catalog), [`GET ${BASE}/specs`]: () => ok([]) };
const plan = {
  products: 3, variants: 4, ready: 2, already: 1, leftOut: 1, newCategories: ["Bags"],
  problems: [{ line: 5, field: "price", rule: "not_a_number", value: "ask us" }], problemCount: 1,
  sample: [{ title: text("Tote"), variants: 2, price: 12000, salePrice: 10000, stock: 5, ready: true }],
  batches: [{ lines: [2, 3], products: 2, first: text("Tote") }, { lines: [4], products: 1, first: text("Mug") }],
};
const added = (count: number) => ok({ added: count, already: 0, leftOut: 0, problems: [] });
const csv = "Name,Price,Size\nTote,120,S\nTote,120,M\nMug,50,\nCap,ask us,\n";

const show = () => renderWithApp(<ImportPage workspaceId="w1" back={(label) => <a href="/products">{label}</a>} />);
async function choose(content = csv, name = "products.csv") {
  await screen.findByText("Your file");
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [new File([content], name)] } });
}
/** From the file to the check, with nothing changed. */
async function toCheck() {
  await choose();
  fireEvent.click(await screen.findByRole("button", { name: "Check my file" }));
  return screen.findByRole("button", { name: "Add 3 products" });
}

describe("ImportPage", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("matches the columns, takes a default, and sends only what is used", async () => {
    const requests = mockApi({ ...reads, [CHECK]: () => ok(plan) });
    show();
    await choose();
    expect(await screen.findByRole("combobox", { name: "Column for Name in English" })).toHaveTextContent("Name");
    expect(screen.getByRole("combobox", { name: "Column for Price" })).toHaveTextContent("Price");
    expect(screen.getByRole("combobox", { name: "Column for Option 1: value" })).toHaveTextContent("Size");
    expect(screen.getByRole("textbox", { name: "Default for Option 1: name" })).toHaveValue("Size");
    expect(screen.queryByRole("textbox", { name: "Default for SKU" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Default for In stock" }), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Check my file" }));

    await screen.findByRole("button", { name: "Add 3 products" });
    const body = (await requests.find((request) => request.url.endsWith("/check"))!.json()) as { fields: unknown[]; rows: unknown[] };
    expect(body.fields).toContainEqual({ field: "stock", default: "10" });
    expect(body.fields).toContainEqual({ field: "title_en", column: 1 });
    expect(body.rows[0]).toEqual({ line: 2, cells: ["120", "Tote", "S"] });

    expect(screen.getByRole("group", { name: "Ready to publish" })).toHaveTextContent("2");
    expect(screen.getByText("New categories to be made: Bags")).toBeInTheDocument();
    const problem = screen.getByText("We can't read it as one number.").closest("tr")!;
    expect(within(problem).getByText("5")).toBeInTheDocument();
    expect(within(problem).getByText("ask us")).toBeInTheDocument();
  });

  it("shows how far the import is and what it is adding, then what came of it", async () => {
    let answer: (() => void) | undefined;
    const requests = mockApi({ ...reads, [CHECK]: () => ok(plan), [RUN]: async () => {
      await new Promise<void>((resolve) => (answer = resolve));
      return added(requests.filter((request) => request.url.endsWith("/import")).length === 1 ? 2 : 1);
    } });
    show();
    fireEvent.click(await screen.findByText("Import products from a file").then(toCheck));
    expect(await screen.findByText("Adding “Tote” and 1 more")).toBeInTheDocument();
    expect(screen.getByText("0 of 3 products")).toBeInTheDocument();
    await waitFor(() => expect(answer).toBeDefined());
    const first = answer!;
    first();
    expect(await screen.findByText("Adding “Mug”")).toBeInTheDocument();
    expect(screen.getByText("2 of 3 products")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", expect.stringMatching(/^66/));
    await waitFor(() => expect(answer).not.toBe(first));
    answer!();
    expect(await screen.findByText("Your products are in")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Products added" })).toHaveTextContent("3");
    expect(screen.getByRole("group", { name: "Left out" })).toHaveTextContent("1");
    const sent = await Promise.all(requests.filter((request) => request.url.endsWith("/import")).map((request) => request.json() as Promise<{ rows: Array<{ line: number }>; publish: boolean }>));
    expect(sent.map((body) => body.rows.map((row) => row.line))).toEqual([[2, 3], [4]]);
    expect(sent[0]!.publish).toBe(false);
  });

  it("stops when a batch is refused, keeps what was added, and goes on from there", async () => {
    let calls = 0;
    mockApi({ ...reads, [CHECK]: () => ok(plan), [RUN]: () => {
      calls += 1;
      return calls === 2 ? apiError(403, "workspace_locked") : added(calls === 1 ? 2 : 1);
    } });
    show();
    fireEvent.click(await toCheck());
    expect(await screen.findByText(/The import stopped\. What was added stays/)).toBeInTheDocument();
    expect(screen.getByText("2 of 3 products")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go on" }));
    expect(await screen.findByText("Your products are in")).toBeInTheDocument();
    expect(calls).toBe(3);
  });

  it("tries a batch again by itself when the connection drops, counting what was added once", async () => {
    let calls = 0;
    mockApi({ ...reads, [CHECK]: () => ok({ ...plan, products: 2, batches: [plan.batches[0]] }), [RUN]: () => {
      calls += 1;
      if (calls === 1) throw new TypeError("Failed to fetch");
      return ok({ added: 0, already: 2, leftOut: 0, problems: [] });
    } });
    show();
    await choose();
    fireEvent.click(await screen.findByRole("button", { name: "Check my file" }));
    fireEvent.click(await screen.findByRole("button", { name: "Add 2 products" }));
    expect(await screen.findByText("Your products are in", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Products added" })).toHaveTextContent("2");
    expect(calls).toBe(2);
  });

  it("stops after the batch on its way when asked to", async () => {
    let answer: (() => void) | undefined;
    let calls = 0;
    mockApi({ ...reads, [CHECK]: () => ok(plan), [RUN]: async () => {
      calls += 1;
      await new Promise<void>((resolve) => (answer = resolve));
      return added(2);
    } });
    show();
    fireEvent.click(await toCheck());
    await waitFor(() => expect(answer).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(await screen.findByText("Stopping after these products")).toBeInTheDocument();
    answer!();
    expect(await screen.findByText(/You stopped the import/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go on" })).toBeInTheDocument();
    expect(calls).toBe(1);
  });

  it("says what is wrong with a file, asks for the names' column, and shows a check that failed", async () => {
    mockApi({ ...reads, [CHECK]: () => apiError(403, "workspace_locked") });
    show();
    await choose("name\n");
    expect(await screen.findByText(/There are no rows in this file/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Remove/ }));
    await choose("Whatever,Price\nTote,5\n");
    expect(await screen.findByRole("button", { name: "Check my file" })).toBeDisabled();
    expect(screen.getByText("Choose the column with your products' names to go on.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByRole("button", { name: /Remove/ }));
    await choose();
    fireEvent.click(await screen.findByRole("button", { name: "Check my file" }));
    expect(await screen.findByText(/We couldn't check your file\./)).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi(reads);
    show();
    expect(await screen.findByRole("heading", { name: "استورد منتجاتك من ملف" })).toBeInTheDocument();
  });
});
