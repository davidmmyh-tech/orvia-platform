import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { StoreMessage } from "../../shared/inbox.service";
import { MessagesPage } from "./messages.page";

const BASE = "/v1/workspaces/w1/messages";
const QUESTION: StoreMessage = { id: "m1", kind: "question", source: "contact", status: "new", body: "Do you ship to Aswan?", name: "Test Shopper 1", email: "shopper-1@example.test", phone: "+201000000001", language: "en", createdAt: "2026-12-22T10:00:00.000Z" };
const COMPLAINT: StoreMessage = { ...QUESTION, id: "m2", kind: "complaint", status: "read", body: "My order came late.", name: null, email: null };
const page = (items: StoreMessage[], nextCursor: string | null = null) => ok({ items, nextCursor, unread: items.filter((item) => item.status === "new").length });
const show = () => renderWithApp(<MessagesPage workspaceId="w1" workspaceName="Test Business 1" websiteLink={(label) => <a href="/w/w1/website">{label}</a>} />);

describe("MessagesPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("loads, then says what failed with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : page([QUESTION])) });
    show();
    expect(await screen.findByText(/We couldn't load your messages\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Do you ship to Aswan?")).toBeInTheDocument();
  });

  it("says what to do first when the store has no address yet", async () => {
    mockApi({ [`GET ${BASE}`]: () => apiError(409, "store_not_set_up") });
    show();
    expect(await screen.findByText(/Your store isn't set up yet\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Set up your website" })).toHaveAttribute("href", "/w/w1/website");
  });

  it("says no message came yet, and lets a narrowed list be cleared", async () => {
    const requests = mockApi({ [`GET ${BASE}`]: () => page([]) });
    show();
    expect(await screen.findByText(/No open messages\./)).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Done" }), { button: 0 });
    expect(await screen.findByText("No done messages yet.")).toBeInTheDocument();
    expect(new URL(requests.at(-1)!.url).searchParams.get("status")).toBe("done");
  });

  it("shows each message with who wrote it and the ways to answer them", async () => {
    mockApi({ [`GET ${BASE}`]: () => page([QUESTION, COMPLAINT]) });
    show();
    const question = (await screen.findByText("Do you ship to Aswan?")).closest("li")!;
    // Whose store's messages these are.
    expect(screen.getByText("In Test Business 1")).toBeInTheDocument();
    expect(within(question).getByText("New")).toBeInTheDocument();
    expect(within(question).getByText("Test Shopper 1")).toBeInTheDocument();
    expect(within(question).getByRole("link", { name: "Email" })).toHaveAttribute("href", "mailto:shopper-1@example.test");
    expect(within(question).getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:+201000000001");
    expect(within(question).getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/201000000001");
    const complaint = screen.getByText("My order came late.").closest("li")!;
    expect(within(complaint).getByText("No name given")).toBeInTheDocument();
    expect(within(complaint).queryByRole("link", { name: "Email" })).not.toBeInTheDocument();
    expect(within(complaint).queryByText("New")).not.toBeInTheDocument();
  });

  it("marks a message done at once; it moves to the done ones", async () => {
    // The API's list as it is: the message is open until it is saved done.
    let status: StoreMessage["status"] = "new";
    const requests = mockApi({
      [`GET ${BASE}`]: (request) => page(new URL(request.url).searchParams.get("status") === "done" ? (status === "done" ? [{ ...QUESTION, status }] : []) : status === "done" ? [] : [QUESTION]),
      [`PATCH ${BASE}/m1`]: () => {
        status = "done";
        return ok({ ...QUESTION, status });
      },
      [`GET ${BASE}/unread`]: () => ok({ unread: 0 }),
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Mark done" }));
    await waitFor(() => expect(screen.queryByText("Do you ship to Aswan?")).not.toBeInTheDocument());
    expect(await requests.find((request) => request.method === "PATCH")!.json()).toEqual({ status: "done" });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Done" }), { button: 0 });
    expect(await screen.findByRole("button", { name: "Open again" })).toBeInTheDocument();
  });

  it("puts a message back with the reason when the API refuses the change", async () => {
    mockApi({
      [`GET ${BASE}`]: () => page([QUESTION]),
      [`PATCH ${BASE}/m1`]: () => apiError(403, "store_messages_closed"),
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Mark done" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't save. Store messages aren't open right now.");
    expect(screen.getByText("Do you ship to Aswan?")).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => page([QUESTION]) });
    show();
    expect(await screen.findByText("سؤال")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "خلصت" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
