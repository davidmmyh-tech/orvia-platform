import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount, meUsage } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { ChatPage } from "./chat.page";

const base = "/v1/workspaces/w1/chat/conversations";
const conversation = {
  id: "c1",
  title: "Spring ideas",
  createdAt: "2026-01-10T09:00:00.000Z",
  updatedAt: "2026-01-10T09:00:00.000Z",
};
const message = (extra: object) => ({
  id: "m1",
  role: "user",
  content: "Ideas for spring?",
  status: "complete",
  authorName: "Test Owner",
  credits: null,
  createdAt: "2026-01-10T09:00:00.000Z",
  ...extra,
});
const reply = message({
  id: "m2",
  role: "assistant",
  content: "Three **ideas**",
  authorName: null,
  credits: 3,
});
const sse = (...events: [string, object][]) =>
  events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join("");

const page = (conversationId: string | null = "c1", account = meAccount()) =>
  renderWithRouter(
    <ChatPage workspaceId="w1" conversationId={conversationId} account={account} />,
    "/w/w1/chat",
  );

describe("ChatPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("lists the conversations and shows the open one, with the credits each reply used", async () => {
    mockApi({
      [`GET ${base}`]: () => ok({ replies: "open", conversations: [conversation] }),
      [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({}), reply] }),
    });
    await page();
    expect(await screen.findByRole("link", { name: "Spring ideas" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(await screen.findByText("ideas")).toBeInTheDocument();
    expect(screen.getByText("Credits used: 3")).toBeInTheDocument();
  });

  it("sends with Enter, streams the reply as it is written, then shows it saved", async () => {
    let saved = [message({})];
    const requests = mockApi({
      [`GET ${base}`]: () => ok({ replies: "open", conversations: [conversation] }),
      [`GET ${base}/c1`]: () => ok({ conversation, messages: saved }),
      [`POST ${base}/c1/messages`]: () => ok(message({ id: "m3", content: "More" }), 201),
      [`POST ${base}/c1/reply`]: () => {
        saved = [
          message({}),
          reply,
          message({ id: "m3", content: "More" }),
          { ...reply, id: "m4", content: "Streamed reply" },
        ];
        return {
          status: 200,
          raw: sse(
            ["text", { text: "Streamed " }],
            ["text", { text: "reply" }],
            ["done", saved[3]!],
          ),
        };
      },
      "GET /v1/auth/me": () => ok({}),
    });
    await page();
    const box = await screen.findByRole("textbox", { name: "Message" });
    fireEvent.change(box, { target: { value: "More" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(await screen.findByText("Streamed reply")).toBeInTheDocument();
    const sent = requests.find((r) => r.url.endsWith("/c1/messages"))!;
    expect(await sent.json()).toEqual({ content: "More" });
    await waitFor(() => expect(requests.some((r) => r.url.endsWith("/c1/reply"))).toBe(true));
    expect(box).toHaveValue("");
  });

  it("starts a conversation from a new chat and opens it", async () => {
    mockApi({
      [`GET ${base}`]: () => ok({ replies: "open", conversations: [] }),
      [`POST ${base}`]: () => ok(conversation, 201),
      [`POST ${base}/c1/reply`]: () => ({ status: 200, raw: sse(["done", reply]) }),
      [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({}), reply] }),
      "GET /v1/auth/me": () => ok({}),
    });
    const { router } = await page(null);
    expect(await screen.findByText("What should your team work on?")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Message" }), {
      target: { value: "Ideas for spring?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(router.state.location.search).toEqual({ c: "c1" }));
  });

  it("shows a refusal, and keeps conversations readable while chat is closed", async () => {
    mockApi({
      [`GET ${base}`]: () => ok({ replies: "closed", conversations: [conversation] }),
      [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({})] }),
    });
    await page();
    expect(await screen.findByText("Ideas for spring?")).toBeInTheDocument();
    expect(await screen.findByText("Chat isn't open yet.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message" })).toBeDisabled();
  });

  it("says when credits are used up, offering the owner more", async () => {
    mockApi({
      [`GET ${base}`]: () => ok({ replies: "open", conversations: [] }),
    });
    const empty = meUsage({
      credits: { unlimited: false, allowance: 100, monthly: 0, packs: 0, nextResetAt: null },
    });
    await page(null, meAccount({ usage: empty }));
    expect(await screen.findByText("Your AI credits are used up.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Buy more" })).toHaveAttribute(
      "href",
      "/accounts/a1/billing?buy=aiCredits",
    );
    expect(screen.getByRole("textbox", { name: "Message" })).toBeDisabled();
  });

  it("shows why sending was refused", async () => {
    mockApi({
      [`GET ${base}`]: () => ok({ replies: "open", conversations: [conversation] }),
      [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({})] }),
      [`POST ${base}/c1/messages`]: () => apiError(403, "credits_exhausted"),
    });
    await page();
    const box = await screen.findByRole("textbox", { name: "Message" });
    fireEvent.change(box, { target: { value: "More" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => ok({ replies: "open", conversations: [] }) });
    await page(null);
    expect(await screen.findByText("على ماذا يعمل فريقك؟")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "رسالة" })).toBeInTheDocument();
  });
});
