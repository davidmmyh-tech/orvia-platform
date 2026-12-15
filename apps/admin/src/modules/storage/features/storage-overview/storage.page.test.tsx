import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { StorageCheck } from "../../shared/storage.service";
import { checkResult } from "./storage-format";
import { StoragePage } from "./storage.page";

const MB = 1024 * 1024;
const check = (extra: Partial<StorageCheck> = {}): StorageCheck => ({
  startedAt: "2026-01-05T02:40:00.000Z",
  finishedAt: "2026-01-05T02:40:03.000Z",
  blobs: 1204,
  orphans: 0,
  orphansRemoved: 0,
  held: false,
  missing: 0,
  missingFileIds: [],
  tmpCleared: 0,
  errorCode: null,
  byStaff: false,
  ...extra,
});
const numbers = (extra: object = {}) => ({
  totalBytes: 512 * MB,
  files: 812,
  workspaces: 31,
  uploading: 1,
  unsavedFiles: 12,
  unsavedBytes: 30 * MB,
  failedUploads: 2,
  deletionsQueued: 5,
  deletionsStuck: 3,
  exportsInProgress: 1,
  exportsFailed: 0,
  uploadsDone: 240,
  uploadsFailed: 4,
  blobDeletesFailed: 6,
  refusedFull: 7,
  days: 30,
  lastCheck: check(),
  ...extra,
});
const workspace = (n: number) => ({ workspaceId: `w${n}`, workspaceName: `Test Business ${n}`, accountId: `a${n}`, bytes: n * 100 * MB, files: n * 10 });
const list = (items: object[], total = items.length, page = 1) => ({ items, total, page, pageSize: 25 });

const stat = (label: string) => screen.getByText(label).closest("div")!.parentElement!;
const page = () => renderWithApp(<StoragePage accountLink={(accountId) => <a href={`/accounts/${accountId}`}>Open account</a>} />);

describe("StoragePage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows what is stored, what waits, the last check and the workspaces that take the most", async () => {
    mockApi({
      "GET /v1/admin/storage": () => ok(numbers()),
      "GET /v1/admin/storage/workspaces": () => ok(list([workspace(2), workspace(1)])),
    });
    page();
    expect(await screen.findByText("In use, thumbnails included")).toBeInTheDocument();
    expect(within(stat("In use, thumbnails included")).getByText("512 MB")).toBeInTheDocument();
    expect(within(stat("Files stored")).getByText("812")).toBeInTheDocument();
    expect(within(stat("Uploads stored")).getByText("240")).toBeInTheDocument();
    expect(within(stat("Refused: storage full")).getByText("7")).toBeInTheDocument();
    expect(within(stat("Of those, stuck")).getByText("3")).toBeInTheDocument();
    expect(within(stat("Exports being prepared")).getByText("1")).toBeInTheDocument();
    expect(screen.getByText(/1,204 blobs seen; none with no row; no file without its blob/)).toBeInTheDocument();
    // Nothing held: no way to force.
    expect(screen.queryByRole("button", { name: "Remove them anyway" })).not.toBeInTheDocument();

    const row = await screen.findByRole("row", { name: /Test Business 2/ });
    expect(within(row).getByText("200 MB")).toBeInTheDocument();
    expect(within(row).getByText("20")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Open account" })).toHaveAttribute("href", "/accounts/a2");
  });

  it("puts stuck removals back in line and says how many", async () => {
    let stuck = 3;
    const requests = mockApi({
      "GET /v1/admin/storage": () => ok(numbers({ deletionsStuck: stuck })),
      "GET /v1/admin/storage/workspaces": () => ok(list([])),
      "POST /v1/admin/storage/deletions/retry": () => {
        stuck = 0;
        return ok({ count: 3 });
      },
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Try stuck removals again" }));
    expect(await screen.findByText("3 put back in line")).toBeInTheDocument();
    expect(requests.filter((request) => request.method === "POST")).toHaveLength(1);
    // Read again: nothing is stuck, so there is nothing to press.
    expect(await screen.findByRole("button", { name: "Try stuck removals again" })).toBeDisabled();
    expect(await screen.findByText("No workspace keeps a file yet.")).toBeInTheDocument();
  });

  it("starts a check, and forces a held one only after asking", async () => {
    const requests = mockApi({
      "GET /v1/admin/storage": () => ok(numbers({ lastCheck: check({ blobs: 40, orphans: 30, held: true, missing: 2, missingFileIds: ["id-file-1", "id-file-2"], byStaff: true }) })),
      "GET /v1/admin/storage/workspaces": () => ok(list([])),
      "POST /v1/admin/storage/checks": () => ok({ queued: true }),
    });
    page();
    expect(await screen.findByText("The last check removed nothing")).toBeInTheDocument();
    expect(screen.getByText(/30 of 40 blobs have no row/)).toBeInTheDocument();
    expect(screen.getByText("2 files have no blob")).toBeInTheDocument();
    expect(screen.getByText("id-file-1, id-file-2")).toBeInTheDocument();
    expect(screen.getByText(/started by staff/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Run the check now" }));
    expect(await screen.findByText("The check was started. Refresh in a moment for its result.")).toBeInTheDocument();
    const sent = () => requests.filter((request) => request.method === "POST");
    expect(await sent()[0]!.json()).toEqual({ force: false });

    fireEvent.click(screen.getByRole("button", { name: "Remove them anyway" }));
    const dialog = await screen.findByRole("dialog", { name: "Remove every blob with no row?" });
    expect(sent()).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove them" }));
    await vi.waitFor(() => expect(sent()).toHaveLength(2));
    expect(await sent()[1]!.json()).toEqual({ force: true });
  });

  it("moves through the workspaces' pages", async () => {
    const requests = mockApi({
      "GET /v1/admin/storage": () => ok(numbers({ lastCheck: null })),
      "GET /v1/admin/storage/workspaces": (request) => {
        const number = Number(new URL(request.url).searchParams.get("page") ?? 1);
        return ok(list([workspace(number)], 60, number));
      },
    });
    page();
    expect(await screen.findByText("No check has run yet.")).toBeInTheDocument();
    expect(await screen.findByText("Test Business 1")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Test Business 2")).toBeInTheDocument();
    expect(new URL(requests.at(-1)!.url).searchParams.get("page")).toBe("2");
  });

  it("says when the numbers could not be read, or an action was refused", async () => {
    let fail = true;
    mockApi({
      "GET /v1/admin/storage": () => (fail ? apiError(500, "internal_error") : ok(numbers())),
      "GET /v1/admin/storage/workspaces": () => ok(list([])),
      "POST /v1/admin/storage/checks": () => apiError(403, "forbidden"),
    });
    page();
    expect(await screen.findByText("The storage numbers could not be read. Refresh to try again.", {}, { timeout: 5_000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    fireEvent.click(await screen.findByRole("button", { name: "Run the check now" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});

describe("checkResult", () => {
  it("says what a check found, in one line", () => {
    expect(checkResult(check({ finishedAt: null }))).toBe("Running now");
    expect(checkResult(check({ errorCode: "storage_eio" }))).toBe("Stopped with storage_eio");
    expect(checkResult(check({ orphans: 4, orphansRemoved: 3, tmpCleared: 2 }))).toBe("1,204 blobs seen; 3 of 4 with no row removed; no file without its blob; 2 unfinished writes cleared");
    expect(checkResult(check({ blobs: 40, orphans: 30, held: true, missing: 2 }))).toBe("40 blobs seen; 30 with no row, none removed; 2 files with no blob");
  });
});
