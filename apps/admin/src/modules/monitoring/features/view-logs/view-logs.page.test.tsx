import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import type { LogEntry } from "../../shared/monitoring.service";
import { ViewLogsPage } from "./view-logs.page";

const entry = (id: number, overrides: Partial<LogEntry> = {}): LogEntry => ({
  id: String(id),
  time: new Date(Date.UTC(2026, 11, 11, 9, 0, id)).toISOString(),
  level: "info",
  message: `Line ${id}`,
  event: null,
  requestId: null,
  fields: {},
  ...overrides,
});

const newest = [
  entry(12, { level: "error", message: "Unhandled error", event: "http.unhandled_error", requestId: "req-9", fields: { req: { method: "GET", path: "/v1/x" } } }),
  entry(11, { level: "warn", message: "Staff login failed", event: "auth.staff_login_failed", requestId: "req-1", fields: { reason: "wrong_password" } }),
  entry(10, { message: "Server started" }),
];
const older = [entry(9, { message: "Entry published" }), entry(8, { message: "Cache warmed" })];

/** The logs endpoint, paged like the API: the first page, then older lines before id 10. */
function mockLogs() {
  return mockApi({
    "GET /v1/admin/monitoring/logs": (request) => {
      const query = new URL(request.url).searchParams;
      if (query.get("q")) return ok({ items: newest.filter((e) => e.requestId === query.get("q")), nextCursor: null });
      if (query.get("before") === "10") return ok({ items: older, nextCursor: null });
      return ok({ items: newest, nextCursor: "10" });
    },
  });
}

const logRequests = (requests: Request[]) => requests.filter((r) => r.url.includes("/v1/admin/monitoring/logs")).map((r) => new URL(r.url).search);

describe("ViewLogsPage", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("opens on the first page of info and above, not live, and opens a line's details", async () => {
    const requests = mockLogs();
    renderWithApp(<ViewLogsPage />);

    const table = await screen.findByRole("table");
    expect(await within(table).findByText("Unhandled error")).toBeInTheDocument();
    expect(logRequests(requests)).toEqual(["?level=info&limit=25"]);
    expect(screen.getByRole("switch", { name: "Live" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
    expect(screen.getByText("Lines shown: 3, newest first")).toBeInTheDocument();

    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell")[2]!.textContent)).toEqual([
      "Unhandled errorhttp.unhandled_error",
      "Staff login failedauth.staff_login_failed",
      "Server started",
    ]);

    const login = within(table).getByText("Staff login failed").closest("tr")!;
    fireEvent.click(within(login).getByRole("button", { name: /^Show details of the line from/ }));
    expect(within(table).getByText(/"reason": "wrong_password"/)).toBeInTheDocument();
    // A line without fields has nothing to open.
    expect(within(within(table).getByText("Server started").closest("tr")!).queryByRole("button")).toBeNull();
  });

  it("loads older lines after the ones shown, and says when there are no more", async () => {
    const requests = mockLogs();
    renderWithApp(<ViewLogsPage />);
    const table = await screen.findByRole("table");
    await within(table).findByText("Server started");

    fireEvent.click(screen.getByRole("button", { name: "Load older lines" }));
    expect(await within(table).findByText("Cache warmed")).toBeInTheDocument();
    expect(logRequests(requests)).toEqual(["?level=info&limit=25", "?level=info&limit=25&before=10"]);
    expect(within(table).getAllByRole("row")).toHaveLength(1 + 5);
    expect(screen.getByText("No older lines. The API keeps its last 500.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load older lines" })).toBeNull();
  });

  it("searches on the API once typing pauses", async () => {
    const requests = mockLogs();
    renderWithApp(<ViewLogsPage />);
    const table = await screen.findByRole("table");
    await within(table).findByText("Unhandled error");

    fireEvent.change(screen.getByLabelText("Search logs"), { target: { value: "req-1" } });
    await waitFor(() => expect(within(table).queryByText("Unhandled error")).toBeNull());
    expect(within(table).getByText("Staff login failed")).toBeInTheDocument();
    expect(logRequests(requests)).toEqual(["?level=info&limit=25", "?level=info&limit=25&q=req-1"]);

    fireEvent.change(screen.getByLabelText("Search logs"), { target: { value: "nothing like this" } });
    expect(await within(table).findByText("No line matches your search.")).toBeInTheDocument();
  });

  it("says so when there are no lines at that level", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "GET /v1/admin/monitoring/logs": () => ok({ items: [], nextCursor: null }) });
    renderWithApp(<ViewLogsPage />);
    expect(await within(await screen.findByRole("table")).findByText("لا توجد أسطر بهذا المستوى بعد.")).toBeInTheDocument();
  });

  it("stops growing at 200 lines and points to the level and search for older ones", async () => {
    // An endless log: every page of 25 has an older one after it.
    mockApi({
      "GET /v1/admin/monitoring/logs": (request) => {
        const before = Number(new URL(request.url).searchParams.get("before") ?? 10_000);
        const items = Array.from({ length: 25 }, (_, i) => entry(before - 1 - i, { message: `Line ${before - 1 - i}` }));
        return ok({ items, nextCursor: items[24]!.id });
      },
    });
    renderWithApp(<ViewLogsPage />);
    const table = await screen.findByRole("table");
    await within(table).findByText("Line 9999");

    for (let page = 2; page <= 8; page += 1) {
      fireEvent.click(screen.getByRole("button", { name: "Load older lines" }));
      await within(table).findByText(`Line ${10_000 - page * 25}`);
    }
    expect(within(table).getAllByRole("row")).toHaveLength(1 + 200);
    expect(screen.queryByRole("button", { name: "Load older lines" })).toBeNull();
    expect(screen.getByText("Showing the newest 200 lines. Pick a level or search to reach older ones.")).toBeInTheDocument();
  });
});
