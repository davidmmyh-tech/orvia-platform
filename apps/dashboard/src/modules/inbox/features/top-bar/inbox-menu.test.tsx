import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emitRealtime } from "@/lib/realtime";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { InboxMenu } from "./inbox-menu";

const INBOX = "GET /v1/me/inbox";
/** Each workspace's count, and how many of it are chats (none unless given). */
const inbox = (counts: number[], chats: number[] = []) =>
  ok({ unread: counts.reduce((a, b) => a + b, 0), workspaces: counts.map((unread, index) => ({ workspaceId: `w${String(index + 1)}`, name: `Test Business ${String(index + 1)}`, unread, chats: chats[index] ?? 0 })) });
// Radix opens its menu on pointer down.
const open = async (name: string | RegExp) => fireEvent.pointerDown(await screen.findByRole("button", { name }), { button: 0, ctrlKey: false });

describe("InboxMenu", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("counts new messages across every workspace and leads to each one that has some", async () => {
    mockApi({ [INBOX]: () => inbox([2, 0, 1]) });
    await renderWithRouter(<InboxMenu currentId="w1" />);
    await open("Messages: 3 new");
    expect(await screen.findByRole("menuitem", { name: /Test Business 1.*2/ })).toHaveAttribute("href", "/w/w1/messages");
    expect(screen.getByRole("menuitem", { name: /Test Business 3\s*1/ })).toHaveAttribute("href", "/w/w3/messages");
    expect(screen.queryByText("Test Business 2")).not.toBeInTheDocument();
    // The workspace open now is marked, so a count elsewhere reads as elsewhere.
    expect(screen.getByRole("menuitem", { name: /Test Business 1/ })).toHaveTextContent("This workspace");
    expect(screen.getByRole("menuitem", { name: /Test Business 3/ })).not.toHaveTextContent("This workspace");
  });

  it("opens the chats where only chats wait", async () => {
    mockApi({ [INBOX]: () => inbox([2, 3], [2, 1]) });
    await renderWithRouter(<InboxMenu currentId="w1" />);
    await open("Messages: 5 new");
    expect(await screen.findByRole("menuitem", { name: /Test Business 1/ })).toHaveAttribute("href", "/w/w1/messages/chats");
    expect(screen.getByRole("menuitem", { name: /Test Business 2/ })).toHaveAttribute("href", "/w/w2/messages");
  });

  it("says when nothing is new", async () => {
    mockApi({ [INBOX]: () => inbox([0]) });
    await renderWithRouter(<InboxMenu currentId="w1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Messages" })).toBeInTheDocument());
    await open("Messages");
    expect(await screen.findByText("No new messages in any of your workspaces.")).toBeInTheDocument();
  });

  it("says what failed, with a way to try again", async () => {
    let fail = true;
    mockApi({ [INBOX]: () => (fail ? apiError(500, "internal_error") : inbox([1])) });
    await renderWithRouter(<InboxMenu currentId="w1" />);
    await open("Messages");
    expect(await screen.findByRole("alert", {}, { timeout: 5000 })).toHaveTextContent("We couldn't load your messages.");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("menuitem", { name: /Test Business 1/ })).toBeInTheDocument();
  });

  it("reads again when the live connection says a workspace's messages changed", async () => {
    let counts = [0];
    mockApi({ [INBOX]: () => inbox(counts) });
    await renderWithRouter(<InboxMenu currentId="w1" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Messages" })).toBeInTheDocument());
    counts = [4];
    act(() => emitRealtime("inbox.changed", { workspaceId: "w1" }));
    expect(await screen.findByRole("button", { name: "Messages: 4 new" })).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [INBOX]: () => inbox([2]) });
    await renderWithRouter(<InboxMenu currentId="w1" />);
    expect(await screen.findByRole("button", { name: /^الرسايل: \S+ جديدة$/ })).toBeInTheDocument();
  });
});
