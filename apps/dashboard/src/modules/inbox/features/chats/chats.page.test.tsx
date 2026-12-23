import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { StoreChat, StoreChatSummary } from "../../shared/inbox.service";
import { ChatsPage } from "./chats.page";

const BASE = "/v1/workspaces/w1/chats";
const SETTINGS = "/v1/workspaces/w1/chat-settings";
const HOURS = { days: { "0": [{ from: "10:00", to: "18:00" }], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } };
const WAITING: StoreChatSummary = { id: "c1", status: "open", unanswered: true, unread: true, name: "Test Shopper 1", email: null, phone: "+201000000001", language: "ar", lastLine: "", lastLinePicture: true, lastLineAt: "2026-12-22T10:05:00.000Z", createdAt: "2026-12-22T10:00:00.000Z" };
const DONE: StoreChatSummary = { ...WAITING, id: "c2", status: "closed", unanswered: false, unread: false, name: null, phone: null, lastLine: "Thanks", lastLinePicture: false };
const OPEN: StoreChat = {
  ...WAITING,
  lines: [
    { id: "l1", author: "shopper", body: "It came broken", pictureId: null, createdAt: "2026-12-22T10:00:00.000Z", userName: null },
    { id: "l2", author: "shopper", body: "", pictureId: "f1", createdAt: "2026-12-22T10:05:00.000Z", userName: null },
  ],
};

const show = (chatId?: string) =>
  renderWithApp(
    <ChatsPage
      workspaceId="w1"
      workspaceName="Test Business 1"
      chatId={chatId}
      settings={null}
      tabs={null}
      chatLink={(item, children, className) => (
        <a href={`/w/w1/messages/chats?chat=${item.id}`} className={className}>
          {children}
        </a>
      )}
      backLink={(label) => <a href="/w/w1/messages/chats">{label}</a>}
    />,
  );

describe("ChatsPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads, then says what failed with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : ok({ items: [WAITING] })), [`GET ${SETTINGS}`]: () => ok({ enabled: true, hours: HOURS, timeZone: "Africa/Cairo" }) });
    show();
    expect(await screen.findByText(/We couldn't load your chats\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Test Shopper 1")).toBeInTheDocument();
  });

  it("says no chat came yet, and how to turn the chat on when it is off", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok({ items: [] }), [`GET ${SETTINGS}`]: () => ok({ enabled: false, hours: HOURS, timeZone: "Africa/Cairo" }) });
    show();
    expect(await screen.findByText(/Turn the chat on in its settings/)).toBeInTheDocument();
    expect(await screen.findByText("Chat is off")).toBeInTheDocument();
  });

  it("lists chats waiting first, with what is new, and a picture as a picture", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok({ items: [WAITING, DONE] }), [`GET ${SETTINGS}`]: () => ok({ enabled: true, hours: HOURS, timeZone: "Africa/Cairo" }) });
    show();
    const waiting = (await screen.findByText("Test Shopper 1")).closest("a")!;
    expect(within(waiting).getByText("Waiting for an answer")).toBeInTheDocument();
    expect(within(waiting).getByLabelText("Picture")).toBeInTheDocument();
    const closed = screen.getByText("Thanks").closest("a")!;
    expect(within(closed).getByText("Shopper")).toBeInTheDocument();
    expect(within(closed).getByText("Closed")).toBeInTheDocument();
    expect(screen.getByText("Choose a chat to read it and answer.")).toBeInTheDocument();
  });

  it("opens a chat with its pictures, answers it with words, and closes it", async () => {
    let chat = OPEN;
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok({ items: [WAITING] }),
      [`GET ${SETTINGS}`]: () => ok({ enabled: true, hours: HOURS, timeZone: "Africa/Cairo" }),
      [`GET ${BASE}/c1`]: () => ok(chat),
      [`POST ${BASE}/c1/lines`]: () => {
        chat = { ...chat, unanswered: false, lines: [...chat.lines, { id: "l3", author: "merchant", body: "We'll send another", pictureId: null, createdAt: "2026-12-22T10:06:00.000Z", userName: "Test Owner" }] };
        return ok(chat, 201);
      },
      [`PATCH ${BASE}/c1`]: () => {
        chat = { ...chat, status: "closed" };
        return ok(chat);
      },
    });
    show("c1");
    expect(await screen.findByText("It came broken")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "A picture sent in the chat" })).toHaveAttribute("src", expect.stringContaining("/v1/workspaces/w1/files/f1/content?variant=thumbnail"));
    expect(screen.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/201000000001");

    // Nothing to send is said, not sent.
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Write something or add a picture.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "We'll send another" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("We'll send another")).toBeInTheDocument();
    const sent = requests.find((request) => request.method === "POST")!;
    expect((await sent.formData()).get("body")).toBe("We'll send another");
    await waitFor(() => expect(screen.getByLabelText("Your answer")).toHaveValue(""));

    fireEvent.click(screen.getByRole("button", { name: "Close the chat" }));
    expect(await screen.findByText(/This chat is closed\./)).toBeInTheDocument();
    expect(screen.queryByLabelText("Your answer")).not.toBeInTheDocument();
  });

  it("keeps what was typed when an answer fails, and says a chat that is gone", async () => {
    mockApi({
      [`GET ${BASE}`]: () => ok({ items: [WAITING] }),
      [`GET ${SETTINGS}`]: () => ok({ enabled: true, hours: HOURS, timeZone: "Africa/Cairo" }),
      [`GET ${BASE}/c1`]: () => ok(OPEN),
      [`POST ${BASE}/c1/lines`]: () => apiError(409, "store_chat_closed"),
      [`GET ${BASE}/c9`]: () => apiError(404, "store_chat_not_found"),
    });
    const { unmount } = show("c1");
    await screen.findByText("It came broken");
    fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText(/Your answer wasn't sent\. This chat is closed\./)).toBeInTheDocument();
    expect(screen.getByLabelText("Your answer")).toHaveValue("Hello");
    unmount();

    show("c9");
    expect(await screen.findByText(/This chat is gone\./)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Back to the chats" })[0]).toHaveAttribute("href", "/w/w1/messages/chats");
  });
});
