import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { FeedbackFilter } from "../../shared/ai-feedback.service";
import { AiFeedbackPage } from "./ai-feedback.page";
import { filterOptions, goodShare, parseFilter } from "./ai-feedback.schema";

const MODEL = "anthropic:claude@haiku-4.5";
const item = (extra: object = {}) => ({
  id: "f1",
  createdAt: "2026-01-05T08:00:00.000Z",
  workspaceId: "w1",
  workspaceName: "Test Business 1",
  outputKind: "chat_reply",
  action: "chat",
  model: MODEL,
  provider: "simulated",
  role: null,
  rating: "not_good",
  reportReason: "wrong_facts",
  notesStart: "The price is invented.",
  status: "new",
  ...extra,
});
const numbers = {
  from: "2025-12-06",
  to: "2026-01-05",
  rows: [{ model: MODEL, action: "chat", good: 3, notGood: 1, reports: 1, notes: 1, reasons: [{ reason: "wrong_facts", count: 1 }], creditsPerGood: 4.5 }],
};
const LIST = "GET /v1/admin/ai-feedback";
const NUMBERS = "GET /v1/admin/ai-feedback/numbers";
const page = (items: object[], total = items.length) => ok({ items, total, page: 1, pageSize: 50 });

describe("feedback filters", () => {
  it("reads the filters from the address and drops what it does not know", () => {
    expect(parseFilter({ rating: "good", reportReason: "unsafe", status: "reviewed", model: MODEL, action: "chat", workspaceId: "w1", from: "2026-01-01", to: "2026-01-31", page: 3 })).toEqual({
      rating: "good",
      reportReason: "unsafe",
      status: "reviewed",
      model: MODEL,
      action: "chat",
      workspaceId: "w1",
      from: "2026-01-01",
      to: "2026-01-31",
      page: 3,
    });
    expect(parseFilter({ rating: "great", reportReason: "x", status: 1, model: "", from: "yesterday", to: "2026-1-1", page: 1 })).toEqual({});
  });

  it("offers the models and actions the numbers know, and works out the good share", () => {
    expect(filterOptions(undefined)).toEqual({ models: [], actions: [] });
    expect(filterOptions({ ...numbers, rows: [...numbers.rows, { ...numbers.rows[0]!, model: null, action: "draft" }, { ...numbers.rows[0]!, model: "a:b@1" }] } as never)).toEqual({ models: ["a:b@1", MODEL], actions: ["chat", "draft"] });
    expect(goodShare(3, 1)).toBe(75);
    expect(goodShare(0, 0)).toBeNull();
  });
});

describe("AiFeedbackPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  const show = (filter: FeedbackFilter = {}) => {
    const onFilter = vi.fn();
    const onOpen = vi.fn();
    renderWithApp(<AiFeedbackPage filter={filter} onFilter={onFilter} onOpen={onOpen} />);
    return { onFilter, onOpen };
  };

  it("shows the numbers per model and action, and every item with the first line of its notes", async () => {
    mockApi({ [LIST]: () => page([item(), item({ id: "f2", rating: "good", reportReason: null, notesStart: null, status: "reviewed" })]), [NUMBERS]: () => ok(numbers) });
    const { onOpen } = show();
    const [numbersTable, itemsTable] = await screen.findAllByRole("table");
    const numbersRow = await within(numbersTable!).findByRole("row", { name: new RegExp(MODEL.replace(/[.]/g, "\\.")) });
    expect(numbersRow).toHaveTextContent("3 (75%)");
    expect(numbersRow).toHaveTextContent("Wrong or invented facts or prices: 1");
    expect(numbersRow).toHaveTextContent("4.5");
    const rows = await within(itemsTable!).findAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("Not good");
    expect(rows[1]).toHaveTextContent("The price is invented.");
    expect(rows[1]).toHaveTextContent("New");
    expect(rows[2]).toHaveTextContent("Good");
    expect(rows[2]).toHaveTextContent("Reviewed");
    fireEvent.click(within(rows[1]!).getByRole("button", { name: "Open" }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "f1" }));
  });

  it("sends the filters to the API, and changing one goes back to the first page", async () => {
    const requests = mockApi({ [LIST]: () => page([item()], 120), [NUMBERS]: () => ok(numbers) });
    const { onFilter } = show({ rating: "not_good", from: "2026-01-01", page: 2 });
    await screen.findByText("The price is invented.");
    const listUrl = new URL(requests.find((r) => new URL(r.url).pathname === "/v1/admin/ai-feedback")!.url);
    expect(Object.fromEntries(listUrl.searchParams)).toEqual({ rating: "not_good", from: "2026-01-01", page: "2" });
    const numbersUrl = new URL(requests.find((r) => new URL(r.url).pathname.endsWith("/numbers"))!.url);
    expect(Object.fromEntries(numbersUrl.searchParams)).toEqual({ from: "2026-01-01" });
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onFilter).toHaveBeenLastCalledWith({ rating: "not_good", from: "2026-01-01", page: 2 });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Status" }), { key: "ArrowDown" });
    fireEvent.keyDown(await screen.findByRole("option", { name: "Reviewed" }), { key: "Enter" });
    expect(onFilter).toHaveBeenLastCalledWith({ rating: "not_good", from: "2026-01-01", page: undefined, status: "reviewed" });
    fireEvent.click(screen.getByRole("button", { name: "Test Business 1" }));
    expect(onFilter).toHaveBeenLastCalledWith({ rating: "not_good", from: "2026-01-01", page: undefined, workspaceId: "w1" });
  });

  it("says when nothing matches, and when the list cannot be read", async () => {
    mockApi({ [LIST]: () => page([]), [NUMBERS]: () => ok({ ...numbers, rows: [] }) });
    show({ workspaceId: "w1" });
    expect(await screen.findByText("No feedback matches.")).toBeInTheDocument();
    expect(await screen.findByText("No feedback in these days.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "One workspace only: show all" })).toBeInTheDocument();
    vi.unstubAllGlobals();
    mockApi({ [LIST]: () => apiError(403, "forbidden"), [NUMBERS]: () => ok(numbers) });
    show();
    await waitFor(() => expect(screen.getAllByRole("alert").length).toBeGreaterThan(0));
  });
});
