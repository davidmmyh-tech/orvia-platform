import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emitRealtime } from "@/lib/realtime";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { act } from "react";
import type { SupportFilter } from "../../shared/support.service";
import { SupportInboxPage } from "./support-inbox.page";

const NUMBERS = { waitingOnStaff: 2, unassigned: 1, waitingOnMerchant: 3, oldestWaitingSince: "2026-12-22T08:00:00.000Z", medianFirstReplyMinutes: 12 };
const summary = (id: string, extra: object = {}) => ({ id, status: "waiting_on_staff", statusSince: "2026-12-22T09:00:00.000Z", userName: `Test Owner ${id}`, workspaceName: "Test Business 1", lastLine: "My store will not publish.", staff: null, lastLineAt: "2026-12-22T09:00:00.000Z", ...extra });

function renderInbox(filter: SupportFilter = "unassigned", onFilter = vi.fn()) {
  renderWithApp(<SupportInboxPage filter={filter} onFilter={onFilter} conversationLink={(c, children) => <a href={`/support/${c.id}`}>{children}</a>} hoursLink={<a href="/support/hours">Support hours</a>} />);
  return onFilter;
}

describe("SupportInboxPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists who waits, with the numbers above, and leads to each conversation", async () => {
    mockApi({
      "GET /v1/admin/support/summary": () => ok(NUMBERS),
      "GET /v1/admin/support/conversations": () => ok({ items: [summary("c1"), summary("c2", { staff: { id: "s2", name: "Test Support" }, lastLine: "" })], nextCursor: null }),
    });
    const onFilter = renderInbox();
    expect(await screen.findByRole("link", { name: "Test Owner c1" })).toHaveAttribute("href", "/support/c1");
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]!).getByText("Not taken")).toBeInTheDocument();
    expect(within(rows[2]!).getByText("Test Support")).toBeInTheDocument();
    expect(within(rows[2]!).getByText("A picture")).toBeInTheDocument();
    expect(screen.getByText("12 min")).toBeInTheDocument();
    expect(screen.getByText("1 not taken yet")).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Mine" }), { button: 0 });
    expect(onFilter).toHaveBeenCalledWith("mine");
  });

  it("says when a list is empty, what failed with a way to try again, and reads again when told", async () => {
    let fail = true;
    let items: object[] = [];
    mockApi({
      "GET /v1/admin/support/summary": () => ok(NUMBERS),
      "GET /v1/admin/support/conversations": () => (fail ? apiError(500, "internal_error") : ok({ items, nextCursor: null })),
    });
    renderInbox("mine");
    expect(await screen.findByText(/The conversations could not be read\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("You have no open conversation. Take one from Unassigned.")).toBeInTheDocument();
    items = [summary("c3")];
    act(() => emitRealtime("support.changed", { conversationId: "c3" }));
    expect(await screen.findByRole("link", { name: "Test Owner c3" })).toBeInTheDocument();
  });
});
