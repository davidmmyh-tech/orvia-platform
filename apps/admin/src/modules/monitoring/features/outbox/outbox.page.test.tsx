import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { OutboxMessage, OutboxPage as OutboxData } from "../../shared/monitoring.service";
import { OutboxPage } from "./outbox.page";
import { failureLabel, kindLabel, subjectOf } from "./outbox.schema";

const ID = "00000000-0000-4000-8000-0000000000a1";
const stopped: OutboxMessage = {
  id: ID,
  kind: "store.changed",
  payload: { storeId: "00000000-0000-4000-8000-0000000000c1", slugs: ["test-store-1"], pictures: true },
  createdAt: "2026-12-20T09:00:00.000Z",
  attempts: 10,
  lastError: "sites_status_503",
  failedAt: "2026-12-20T11:00:00.000Z",
};
const page = (failed: OutboxMessage[] = [stopped], waiting = 2): OutboxData => ({ numbers: { waiting, failed: failed.length, oldestWaitingAt: waiting ? "2026-12-20T10:00:00.000Z" : null }, failed });

describe("OutboxPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows its numbers and the rows that stopped, each with what it was for and why it failed", async () => {
    mockApi({ "GET /v1/admin/monitoring/outbox": () => ok(page()) });
    renderWithApp(<OutboxPage />);
    const row = (await screen.findByText("test-store-1")).closest("tr")!;
    expect(within(row).getByText("A store's pages and pictures")).toBeInTheDocument();
    expect(within(row).getByText("The stores app answered 503")).toBeInTheDocument();
    expect(within(row).getByText("10")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Waiting" })).toHaveTextContent("2");
  });

  it("shows loading rows, then says when nothing has stopped", async () => {
    let release: () => void = () => undefined;
    mockApi({ "GET /v1/admin/monitoring/outbox": () => new Promise((resolve) => (release = () => resolve(ok(page([], 0))))) });
    renderWithApp(<OutboxPage />);
    expect(await screen.findAllByRole("row")).not.toHaveLength(1);
    release();
    expect(await screen.findByText("Nothing has stopped being tried.")).toBeInTheDocument();
    expect(screen.getByText("None")).toBeInTheDocument();
  });

  it("says when it could not be read, with a way to try again", async () => {
    let fail = true;
    mockApi({ "GET /v1/admin/monitoring/outbox": () => (fail ? apiError(403, "forbidden") : ok(page([], 0))) });
    renderWithApp(<OutboxPage />);
    expect(await screen.findByText(/The outbox could not be read/)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Nothing has stopped being tried.")).toBeInTheDocument();
  });

  it("retries a row, and shows why when the API refuses", async () => {
    let retried = false;
    const requests = mockApi({
      "GET /v1/admin/monitoring/outbox": () => ok(page(retried ? [] : [stopped])),
      [`POST /v1/admin/monitoring/outbox/${ID}/retry`]: () => {
        retried = true;
        return { status: 204 };
      },
    });
    renderWithApp(<OutboxPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Nothing has stopped being tried.")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "POST" && request.url.endsWith("/retry"))).toBe(true);
  });

  it("shows a refused retry", async () => {
    mockApi({ "GET /v1/admin/monitoring/outbox": () => ok(page()), [`POST /v1/admin/monitoring/outbox/${ID}/retry`]: () => apiError(409, "outbox_not_failed") });
    renderWithApp(<OutboxPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Only an item that stopped being tried can be retried or discarded.")).toBeInTheDocument();
  });

  it("discards a row only after it is confirmed", async () => {
    let discarded = false;
    mockApi({
      "GET /v1/admin/monitoring/outbox": () => ok(page(discarded ? [] : [stopped])),
      [`POST /v1/admin/monitoring/outbox/${ID}/discard`]: () => {
        discarded = true;
        return { status: 204 };
      },
    });
    renderWithApp(<OutboxPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
    const dialog = await screen.findByRole("dialog", { name: "Discard this item?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(discarded).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Nothing has stopped being tried.")).toBeInTheDocument();
  });
});

describe("outbox labels", () => {
  it("names kinds and failures, including ones this app does not know", () => {
    expect(kindLabel("order.placed")).toBe("Other (order.placed)");
    expect(failureLabel("sites_timeout")).toBe("No answer in time");
    expect(failureLabel("sites_unreachable")).toBe("The stores app could not be reached");
    expect(failureLabel("no_sender")).toBe("Nothing on this server sends this kind");
    expect(failureLabel("something_new")).toBe("Failed");
    expect(failureLabel(null)).toBe("");
    expect(subjectOf({ payload: { storeId: "s-1", slugs: [] } })).toBe("s-1");
    expect(subjectOf({ payload: {} })).toBe("");
  });
});
