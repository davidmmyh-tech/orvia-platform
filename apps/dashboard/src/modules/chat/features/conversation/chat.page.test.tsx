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
  pictures: [],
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

const libraryFile = (id: string) => ({
  id,
  kind: "photo",
  name: `${id}.jpg`,
  mimeType: "image/jpeg",
  sizeBytes: 1000,
  width: 800,
  height: 600,
  hasThumbnail: true,
  uploadedByName: "Test Owner",
  createdAt: "2026-01-10T09:00:00.000Z",
  expiresAt: null,
  logoSlot: null,
  photoLabel: null,
  productId: null,
});
const library = (...ids: string[]) =>
  ok({ items: ids.map(libraryFile), total: ids.length, page: 1, pageSize: 50, workspaceBytes: 0, canManage: true });
const withPictures = { replies: "open", pictures: true, maxPictures: 4 };

describe("ChatPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  describe("pictures", () => {
    it("adds pictures from the library, shows them in the composer, and sends their ids with the message", async () => {
      let sent: unknown;
      const saved = message({ id: "m9", content: "Which sells better?", pictures: [{ fileId: "tote", name: "tote.jpg" }, { fileId: "mug", name: "mug.jpg" }] });
      const messages: object[] = [];
      mockApi({
        [`GET ${base}`]: () => ok({ ...withPictures, conversations: [conversation] }),
        [`GET ${base}/c1`]: () => ok({ conversation, messages }),
        "GET /v1/workspaces/w1/files": () => library("tote", "mug"),
        [`POST ${base}/c1/messages`]: async (request) => {
          sent = await request.json();
          messages.push(saved);
          return ok(saved, 201);
        },
        [`POST ${base}/c1/reply`]: () => ({ status: 200, raw: sse(["done", reply]) }),
        "GET /v1/me": () => apiError(401, "unauthorized"),
      });
      await page();
      fireEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
      fireEvent.click(await screen.findByRole("checkbox", { name: "tote.jpg" }));
      fireEvent.click(await screen.findByRole("checkbox", { name: "mug.jpg" }));
      fireEvent.click(screen.getByRole("button", { name: "Add 2 pictures" }));

      const added = await screen.findByRole("list", { name: "Pictures with this message" });
      expect(added.querySelectorAll("img")).toHaveLength(2);
      // One can be taken out again before sending.
      fireEvent.click(screen.getByRole("button", { name: "Remove mug.jpg" }));
      expect(added.querySelectorAll("img")).toHaveLength(1);

      fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: "Which sells better?" } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
      await waitFor(() => expect(sent).toEqual({ content: "Which sells better?", fileIds: ["tote"] }));
      // The composer is empty again; the message shows its pictures.
      await waitFor(() => expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue(""));
      expect(await screen.findByRole("link", { name: "Open tote.jpg" })).toHaveAttribute(
        "href",
        expect.stringContaining("/v1/workspaces/w1/files/tote/content"),
      );
    });

    it("a message the API refuses comes back to the composer, with its pictures and the reason", async () => {
      mockApi({
        [`GET ${base}`]: () => ok({ ...withPictures, conversations: [conversation] }),
        [`GET ${base}/c1`]: () => ok({ conversation, messages: [] }),
        "GET /v1/workspaces/w1/files": () => library("tote"),
        [`POST ${base}/c1/messages`]: () => apiError(409, "chat_pictures_unsupported"),
      });
      await page();
      fireEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
      fireEvent.click(await screen.findByRole("checkbox", { name: "tote.jpg" }));
      fireEvent.click(screen.getByRole("button", { name: "Add 1 picture" }));
      fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: "Look" } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
      expect(await screen.findByText(/can't read pictures right now/)).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Look");
      expect(screen.getByRole("button", { name: "Remove tote.jpg" })).toBeInTheDocument();
    });

    it("a picture deleted since shows as removed", async () => {
      mockApi({
        [`GET ${base}`]: () => ok({ ...withPictures, conversations: [conversation] }),
        [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({ pictures: [{ fileId: null, name: null }] })] }),
      });
      await page();
      expect(await screen.findByRole("img", { name: "Picture removed" })).toBeInTheDocument();
    });

    it("no button to add pictures while the model reads none", async () => {
      mockApi({
        [`GET ${base}`]: () => ok({ replies: "open", pictures: false, maxPictures: 4, conversations: [conversation] }),
        [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({})] }),
      });
      await page();
      await screen.findByText("Ideas for spring?");
      expect(screen.queryByRole("button", { name: "Add pictures" })).not.toBeInTheDocument();
    });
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
