import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount, meAddOns, meLines, meUsage } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter, sse } from "@/test/render";
import { type ChatAccess, ChatPage } from "./chat.page";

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
  mine: true,
  authorName: "Test Owner",
  pictures: [],
  choices: [],
  credits: null,
  proposals: [],
  createdAt: "2026-01-10T09:00:00.000Z",
  ...extra,
});
const reply = message({
  id: "m2",
  role: "assistant",
  content: "Three **ideas**",
  mine: false,
  authorName: null,
  credits: 3,
});

const open: ChatAccess = { replies: "open", role: "chat", briefReady: true, pictures: false, maxPictures: 4, voice: false };
const withPictures: ChatAccess = { ...open, pictures: true };
const empty = () => ok({ conversation, messages: [] });

/** A reply's stream, written piece by piece as the API would. `cut`: the connection is lost. */
function live() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const raw = new ReadableStream<Uint8Array>({ start: (given) => void (controller = given) });
  return {
    raw,
    write: (...events: [string, object][]) => controller.enqueue(new TextEncoder().encode(sse(...events))),
    end: () => controller.close(),
    cut: () => controller.error(new TypeError("network error")),
  };
}
const write = (words: string) => {
  const box = screen.getByRole("textbox", { name: "Message" });
  fireEvent.change(box, { target: { value: words } });
  fireEvent.keyDown(box, { key: "Enter" });
};
/** Work a card proposed, for a campaign with one post. */
const proposal = (id: string, extra: object = {}, item: object = {}) => ({
  id,
  status: "open",
  standing: "current",
  replacedById: null,
  notes: [],
  dropped: [],
  canConfirm: true,
  items: [{ kind: "product_work", role: "designer", payload: { make: "shots", fileIds: [], note: "On marble" }, state: "waiting", target: null, targetId: null, targetIds: [], replaces: [], errorCode: null, ...item }],
  ...extra,
});

const page = (access: ChatAccess = open, account = meAccount()) =>
  renderWithRouter(
    <ChatPage workspaceId="w1" conversationId="c1" account={account} access={access} />,
    "/w/w1/campaigns/k1",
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
      await page(withPictures);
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
        [`GET ${base}/c1`]: () => ok({ conversation, messages: [] }),
        "GET /v1/workspaces/w1/files": () => library("tote"),
        [`POST ${base}/c1/messages`]: () => apiError(409, "chat_pictures_unsupported"),
      });
      await page(withPictures);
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
        [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({ pictures: [{ fileId: null, name: null }] })] }),
      });
      await page(withPictures);
      expect(await screen.findByRole("img", { name: "Picture removed" })).toBeInTheDocument();
    });

    it("no button to add pictures while the model reads none", async () => {
      mockApi({
        [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({})] }),
      });
      await page();
      await screen.findByText("Ideas for spring?");
      expect(screen.queryByRole("button", { name: "Add pictures" })).not.toBeInTheDocument();
    });
  });

  it("shows the messages, with the credits each reply used", async () => {
    mockApi({
      [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({}), reply] }),
    });
    await page();
    expect(await screen.findByText("ideas")).toBeInTheDocument();
    expect(screen.getByText("Credits used: 3")).toBeInTheDocument();
    // The replies are the role's that leads the chat, as the API names it.
    expect(screen.getByText("Team chat")).toBeInTheDocument();
    expect(screen.queryByText("Your team")).not.toBeInTheDocument();
  });

  it("the replies are your team's until the API has said which role answers", async () => {
    mockApi({
      [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({}), reply] }),
    });
    await page({ ...open, role: undefined });
    expect(await screen.findByText("Your team")).toBeInTheDocument();
    expect(screen.queryByText("Team chat")).not.toBeInTheDocument();
  });

  it("a reply that asks for a choice offers its answers; picking one sends it, and what was being typed stays", async () => {
    let sent: unknown;
    const asked = { ...reply, content: "What should lead?", choices: ["Quality first", "The new brand"] };
    const messages: object[] = [message({}), asked];
    const picked = message({ id: "m3", content: "The new brand" });
    mockApi({
      [`GET ${base}/c1`]: () => ok({ conversation, messages }),
      [`POST ${base}/c1/messages`]: async (request) => {
        sent = await request.json();
        messages.push(picked);
        return ok(picked, 201);
      },
      [`POST ${base}/c1/reply`]: () => {
        const answer = { ...reply, id: "m4", content: "Then we open with the story." };
        messages.push(answer);
        return { status: 200, raw: sse(["done", answer]) };
      },
      "GET /v1/me": () => apiError(401, "unauthorized"),
    });
    await page();
    const answers = await screen.findByRole("list", { name: "Quick answers" });
    expect(within(answers).getAllByRole("button").map((b) => b.textContent)).toEqual(["Quality first", "The new brand", "Write my own answer"]);
    // An answer of their own: sends nothing, and leads to the message box.
    fireEvent.click(within(answers).getByRole("button", { name: "Write my own answer" }));
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveFocus();
    expect(sent).toBeUndefined();
    fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: "half a thought" } });
    fireEvent.click(within(answers).getByRole("button", { name: "The new brand" }));
    await waitFor(() => expect(sent).toEqual({ content: "The new brand" }));
    expect(await screen.findByText("Then we open with the story.")).toBeInTheDocument();
    // The answers belonged to the question that was answered.
    expect(screen.queryByRole("list", { name: "Quick answers" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("half a thought");
  });

  it("offers no answers under an older reply, or where the person cannot write", async () => {
    const asked = { ...reply, content: "What should lead?", choices: ["Quality first", "The new brand"] };
    mockApi({ [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({}), asked, message({ id: "m3", content: "Neither" })] }) });
    await page();
    expect(await screen.findByText("Neither")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Quick answers" })).not.toBeInTheDocument();
  });

  it("an empty chat offers no way to start work that is turned off", async () => {
    mockApi({ [`GET ${base}/c1`]: empty, "GET /v1/flags": () => ok({ agents: true, ai_media: false, ai_video: false, sites: true, site_pages: false }) });
    await page();
    const ways = await screen.findByRole("list", { name: "Ways to start" });
    await waitFor(() => expect(within(ways).getAllByRole("button").map((b) => b.textContent)).toEqual(["Give me ideas", "Plan a campaign", "Write posts", "Add a product", "Design my store"]));
  });

  it("an empty chat offers a way to start each thing the chat can do, which fills the composer", async () => {
    mockApi({ [`GET ${base}/c1`]: empty });
    await page();
    expect(await screen.findByText("What can your team do for you?")).toBeInTheDocument();
    expect(screen.getByText("Everything starts here")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Ways to start" })).getAllByRole("button").map((b) => b.textContent)).toEqual(["Give me ideas", "Plan a campaign", "Write posts", "Product pictures", "A short video", "A 3D model", "Add a product", "Design my store", "Make a page"]);
    fireEvent.click(screen.getByRole("button", { name: "Product pictures" }));
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Make pictures of my product. I'll send you a photo of it.");
  });

  it("a message whose reply never started can be answered again", async () => {
    let calls = 0;
    const answered = message({ id: "m2", role: "assistant", content: "Three ideas for spring.", authorName: null });
    mockApi({
      [`GET ${base}/c1`]: () => ok({ conversation, messages: calls > 1 ? [message({}), answered] : [message({})] }),
      [`POST ${base}/c1/reply`]: () => (++calls === 1 ? apiError(503, "ai_unavailable") : { status: 200, raw: sse(["text", { text: "Three ideas for spring." }], ["done", answered]) }),
      "GET /v1/auth/me": () => ok({}),
    });
    await page();
    expect(await screen.findByText("Your team didn't answer this message.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    // Refused again: the reason shows and the way to try stays.
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Three ideas for spring.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Your team didn't answer this message.")).not.toBeInTheDocument());
  });

  it("copies a reply's text, and says so for a moment", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    mockApi({ [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({}), message({ id: "m2", role: "assistant", content: "Three ideas for spring.", authorName: null })] }) });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Copy" }));
    expect(writeText).toHaveBeenCalledWith("Three ideas for spring.");
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  /** ai-and-chat.md, A reply goes on */
  describe("a reply is the chat's, not the page's", () => {
    const later = (extra: object) => message({ id: "m3", content: "Shorter, please", createdAt: "2026-01-10T09:05:00.000Z", ...extra });

    it("Stop asks the API to end it: the words stay where they were until the chat has them, marked as stopped", async () => {
      const stream = live();
      let messages: object[] = [message({})];
      let stopped = false;
      mockApi({
        [`GET ${base}/c1`]: () => ok({ conversation, messages, replying: messages.length === 2 }),
        [`POST ${base}/c1/messages`]: () => {
          messages = [message({}), later({})];
          return ok(later({}), 201);
        },
        [`POST ${base}/c1/reply`]: () => ({ status: 200, raw: stream.raw }),
        [`POST ${base}/c1/stop`]: () => {
          stopped = true;
          return { status: 204 };
        },
        "GET /v1/me": () => apiError(401, "unauthorized"),
      });
      await page();
      await screen.findByText("Ideas for spring?");
      write("Shorter, please");
      const stop = await screen.findByRole("button", { name: "Stop" });
      stream.write(["text", { text: "A shorter" }]);
      expect(await screen.findByText("A shorter")).toBeInTheDocument();
      fireEvent.click(stop);
      await waitFor(() => expect(stopped).toBe(true));
      // Told to stop, and still being heard: the button turns, and nothing the person read is taken away.
      expect(screen.getByRole("button", { name: "Stop" })).toBeDisabled();
      expect(screen.getByText("A shorter")).toBeInTheDocument();
      const saved = { ...reply, id: "m4", content: "A shorter", status: "stopped", credits: 1, createdAt: "2026-01-10T09:05:05.000Z" };
      messages = [message({}), later({}), saved];
      stream.write(["done", saved]);
      stream.end();
      expect(await screen.findByText("Stopped.")).toBeInTheDocument();
      expect(screen.getAllByText("A shorter")).toHaveLength(1);
      expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
      expect(screen.queryByText("Your team didn't answer this message.")).not.toBeInTheDocument();
    });

    it("opened while a reply is being written: says so, offers Stop, and shows it once it is there", async () => {
      let over = false;
      mockApi({ [`GET ${base}/c1`]: () => ok({ conversation, messages: over ? [message({}), reply] : [message({})], replying: !over }) });
      await page();
      expect(await screen.findByText("Writing the reply…")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
      // Nothing went wrong: it is not said to be unanswered, and there is nothing to try again.
      expect(screen.queryByText("Your team didn't answer this message.")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
      over = true;
      expect(await screen.findByText("ideas", undefined, { timeout: 4000 })).toBeInTheDocument();
      expect(screen.queryByText("Writing the reply…")).not.toBeInTheDocument();
    });

    it("the connection is lost: the words that came stay, and the rest is followed until the whole reply is there", async () => {
      const stream = live();
      let messages: object[] = [message({})];
      let over = false;
      mockApi({
        [`GET ${base}/c1`]: () => ok({ conversation, messages: over ? [...messages, { ...reply, id: "m4", content: "Three ideas, whole." }] : messages, replying: messages.length === 2 && !over }),
        [`POST ${base}/c1/messages`]: () => {
          messages = [message({}), later({})];
          return ok(later({}), 201);
        },
        [`POST ${base}/c1/reply`]: () => ({ status: 200, raw: stream.raw }),
        "GET /v1/me": () => apiError(401, "unauthorized"),
      });
      await page();
      await screen.findByText("Ideas for spring?");
      write("Shorter, please");
      await screen.findByRole("button", { name: "Stop" });
      stream.write(["text", { text: "Three ideas," }]);
      expect(await screen.findByText("Three ideas,")).toBeInTheDocument();
      stream.cut();
      expect(await screen.findByText("Writing the reply…")).toBeInTheDocument();
      expect(screen.getByText("Three ideas,")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      over = true;
      expect(await screen.findByText("Three ideas, whole.", undefined, { timeout: 4000 })).toBeInTheDocument();
      expect(screen.queryByText("Three ideas,")).not.toBeInTheDocument();
    });

    it("a message sent while another person's reply is written is kept below it, and gets its own once that one is over", async () => {
      const theirs = message({ id: "m1", mine: false, authorName: "Test Teammate", content: "What sells best?" });
      let messages: object[] = [theirs];
      let writing = true;
      let asked = 0;
      mockApi({
        [`GET ${base}/c1`]: () => ok({ conversation, messages, replying: writing }),
        [`POST ${base}/c1/messages`]: () => {
          messages = [theirs, later({ content: "And in summer?" })];
          return ok(later({ content: "And in summer?" }), 201);
        },
        [`POST ${base}/c1/reply`]: () => {
          asked += 1;
          if (writing) return apiError(409, "chat_reply_running");
          const own = { ...reply, id: "m4", content: "In summer, the tote.", createdAt: "2026-01-10T09:07:00.000Z" };
          messages = [...messages, own];
          return { status: 200, raw: sse(["done", own]) };
        },
        "GET /v1/me": () => apiError(401, "unauthorized"),
      });
      await page();
      expect(await screen.findByText("Test Teammate")).toBeInTheDocument();
      expect(await screen.findByText("Writing the reply…")).toBeInTheDocument();
      // The composer waits for Send, as one chat has one reply at a time; the words can be written meanwhile.
      expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
      expect(asked).toBe(0);
      // The other reply ends.
      writing = false;
      messages = [theirs, { ...reply, id: "m2", content: "The tote sells best.", createdAt: "2026-01-10T09:01:00.000Z" }];
      expect(await screen.findByText("The tote sells best.", undefined, { timeout: 4000 })).toBeInTheDocument();
      write("And in summer?");
      expect(await screen.findByText("In summer, the tote.")).toBeInTheDocument();
      expect(asked).toBe(1);
    });

    it("someone else's reply began a moment before: the message is kept, is no error, and is answered after it", async () => {
      let messages: object[] = [message({}), reply];
      let writing = false;
      let asked = 0;
      mockApi({
        [`GET ${base}/c1`]: () => ok({ conversation, messages, replying: writing }),
        [`POST ${base}/c1/messages`]: () => {
          writing = true;
          messages = [...messages, later({})];
          return ok(later({}), 201);
        },
        [`POST ${base}/c1/reply`]: () => {
          asked += 1;
          if (asked === 1) return apiError(409, "chat_reply_running");
          const own = { ...reply, id: "m4", content: "Shorter ideas.", createdAt: "2026-01-10T09:07:00.000Z" };
          messages = [...messages, own];
          return { status: 200, raw: sse(["done", own]) };
        },
        "GET /v1/me": () => apiError(401, "unauthorized"),
      });
      await page();
      await screen.findByText("ideas");
      write("Shorter, please");
      expect(await screen.findByText("Writing the reply…")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      writing = false;
      expect(await screen.findByText("Shorter ideas.", undefined, { timeout: 5000 })).toBeInTheDocument();
      expect(asked).toBe(2);
      expect(screen.queryByText("Your team didn't answer this message.")).not.toBeInTheDocument();
    });

    it("the same words sent twice are two messages", async () => {
      let messages: object[] = [message({ content: "Yes" }), reply];
      let save: () => void = () => undefined;
      const saving = new Promise<void>((resolve) => (save = resolve));
      mockApi({
        [`GET ${base}/c1`]: () => ok({ conversation, messages, replying: false }),
        [`POST ${base}/c1/messages`]: async () => {
          await saving;
          return ok(later({ content: "Yes" }), 201);
        },
        [`POST ${base}/c1/reply`]: () => {
          const own = { ...reply, id: "m4", content: "Good.", createdAt: "2026-01-10T09:07:00.000Z" };
          messages = [...messages, later({ content: "Yes" }), own];
          return { status: 200, raw: sse(["done", own]) };
        },
        "GET /v1/me": () => apiError(401, "unauthorized"),
      });
      await page();
      await screen.findByText("ideas");
      write("Yes");
      // While it is saved, and after.
      await waitFor(() => expect(screen.getAllByText("Yes")).toHaveLength(2));
      save();
      expect(await screen.findByText("Good.")).toBeInTheDocument();
      expect(screen.getAllByText("Yes")).toHaveLength(2);
    });

    it("another person's message carries their name; one whose account is gone is a former member; the reader's own carries none", async () => {
      mockApi({ [`GET ${base}/c1`]: () => ok({ conversation, replying: false, messages: [message({ mine: false, authorName: "Test Teammate" }), message({ id: "m5", mine: false, authorName: null, content: "Old question" }), message({ id: "m6", content: "Mine" }), reply] }) });
      await page();
      expect(await screen.findByText("Test Teammate")).toBeInTheDocument();
      expect(screen.getByText("Former member")).toBeInTheDocument();
      expect(screen.getByText("Mine")).toBeInTheDocument();
      expect(screen.queryByText("Test Owner")).not.toBeInTheDocument();
    });
  });

  /** ai-and-chat.md, When a card is outdated */
  describe("a card, once something was said after it", () => {
    const offered = (id: string, extra: object, at: string, words = "Here it is.") => ({ ...reply, id, content: words, createdAt: at, proposals: [extra] });

    it("writing after it holds its Confirm at once; the reply's newer card makes it outdated and leads to itself", async () => {
      const stream = live();
      let messages: object[] = [message({}), offered("m2", proposal("p1"), "2026-01-10T09:01:00.000Z")];
      let replying = false;
      const change = message({ id: "m3", content: "On wood, please", createdAt: "2026-01-10T09:02:00.000Z" });
      mockApi({
        [`GET ${base}/c1`]: () => ok({ conversation, messages, replying }),
        [`POST ${base}/c1/messages`]: () => {
          messages = [...messages, change];
          replying = true;
          return ok(change, 201);
        },
        [`POST ${base}/c1/reply`]: () => ({ status: 200, raw: stream.raw }),
        "GET /v1/me": () => apiError(401, "unauthorized"),
        "GET /v1/workspaces/w1/chat/waiting": () => ok({ items: [] }),
      });
      await page();
      const confirm = await screen.findByRole("button", { name: "Confirm" });
      expect(confirm).toBeEnabled();
      write("On wood, please");
      // From the moment it is sent, before the reply has begun.
      await waitFor(() => expect(confirm).toBeDisabled());
      expect(screen.getByText("Waiting for the reply to the last message, as it may change this.")).toBeInTheDocument();
      stream.write(["text", { text: "On wood." }]);
      expect(await screen.findByText("On wood.")).toBeInTheDocument();
      expect(confirm).toBeDisabled();
      const newer = offered("m4", proposal("p2", {}, { payload: { make: "shots", fileIds: [], note: "On wood" } }), "2026-01-10T09:03:00.000Z", "On wood.");
      messages = [message({}), offered("m2", proposal("p1", { status: "dismissed", standing: "replaced", replacedById: "p2" }), "2026-01-10T09:01:00.000Z"), change, newer];
      replying = false;
      stream.write(["done", newer]);
      stream.end();
      expect(await screen.findByText("A newer version took its place, so this one can't be confirmed.")).toBeInTheDocument();
      // One card is left to confirm: the newer one.
      expect(screen.getAllByRole("button", { name: "Confirm" })).toHaveLength(1);
      expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled();
      fireEvent.click(screen.getByRole("button", { name: "See the newer one" }));
      await waitFor(() => expect(document.activeElement).toHaveAttribute("data-review", "p2"));
    });

    it("answered with no newer card: it can be confirmed again, and says it is from before the last message", async () => {
      let messages: object[] = [message({}), offered("m2", proposal("p1"), "2026-01-10T09:01:00.000Z")];
      const question = message({ id: "m3", content: "How long does it take?", createdAt: "2026-01-10T09:02:00.000Z" });
      mockApi({
        [`GET ${base}/c1`]: () => ok({ conversation, messages, replying: false }),
        [`POST ${base}/c1/messages`]: () => ok(question, 201),
        [`POST ${base}/c1/reply`]: () => {
          const own = { ...reply, id: "m4", content: "A few minutes.", createdAt: "2026-01-10T09:03:00.000Z" };
          messages = [message({}), offered("m2", proposal("p1", { standing: "earlier" }), "2026-01-10T09:01:00.000Z"), question, own];
          return { status: 200, raw: sse(["done", own]) };
        },
        "GET /v1/me": () => apiError(401, "unauthorized"),
        "GET /v1/workspaces/w1/chat/waiting": () => ok({ items: [] }),
      });
      await page();
      await screen.findByRole("button", { name: "Confirm" });
      write("How long does it take?");
      expect(await screen.findByText("A few minutes.")).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled());
      expect(screen.getByText("This is from before the last message. Confirm it only if it is still what you want.")).toBeInTheDocument();
    });
  });

  it("a refusal for want of credits offers the ways to more", async () => {
    mockApi({
      [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({})], replying: false }),
      [`POST ${base}/c1/reply`]: () => apiError(403, "credits_exhausted"),
      "GET /v1/me": () => apiError(401, "unauthorized"),
      "GET /v1/accounts/a1/add-ons": () => ok(meAddOns()),
      "GET /v1/accounts/a1/lines": () => ok(meLines()),
    });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("There aren't enough AI credits left for this. More can be added under Billing.");
    expect(await screen.findByRole("link", { name: "Top up once" })).toBeInTheDocument();
  });

  it("says when the messages did not load, and reads them again on request", async () => {
    let fail = true;
    mockApi({
      [`GET ${base}/c1`]: () =>
        fail ? apiError(403, "forbidden") : ok({ conversation, messages: [message({})] }),
    });
    await page();
    expect(await screen.findByText("The messages did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ideas for spring?")).toBeInTheDocument();
  });

  it("waits for the workspace's brief: the composer is off, and managers get the way to prepare it", async () => {
    mockApi({ [`GET ${base}/c1`]: empty });
    await page({ ...open, briefReady: false });
    expect(await screen.findByText(/Finish preparing this workspace first/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Prepare the workspace" })).toHaveAttribute(
      "href",
      "/w/w1/brief",
    );
    expect(screen.getByRole("textbox", { name: "Message" })).toBeDisabled();
  });

  it("sends with Enter, streams the reply as it is written, then shows it saved", async () => {
    let saved = [message({})];
    const requests = mockApi({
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

  it("says what the reply is at: looking at the picture, each thing it reads by name, putting the answer together, then each part of the work under the words", async () => {
    let write: (...events: Array<[string, unknown]>) => void = () => undefined;
    let open: () => void = () => undefined;
    let end: () => void = () => undefined;
    const opened = new Promise<void>((resolve) => (open = resolve));
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        end = () => controller.close();
        write = (...events) => controller.enqueue(new TextEncoder().encode(events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join("")));
      },
    });
    const picture = { fileId: "f1", name: "f1.jpg" };
    const saved = message({ id: "m3", content: "A reel", pictures: [picture] });
    let messages: object[] = [];
    mockApi({
      [`GET ${base}/c1`]: () => ok({ conversation, messages }),
      "GET /v1/workspaces/w1/files": () => library("f1"),
      [`POST ${base}/c1/messages`]: () => ok(saved, 201),
      [`POST ${base}/c1/reply`]: async () => {
        await opened;
        return { status: 200, raw: body };
      },
      "GET /v1/auth/me": () => ok({}),
    });
    await page(withPictures);
    fireEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "f1.jpg" }));
    fireEvent.click(screen.getByRole("button", { name: "Add 1 picture" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: "A reel" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    // The API reads the picture before the reply begins.
    expect(await screen.findByText("Looking at your picture…")).toBeInTheDocument();
    open();
    expect(await screen.findByText("Thinking…")).toBeInTheDocument();
    write(["reading", { reads: [{ reader: "putOn", about: null }, { reader: "product", about: "Classic tote" }] }]);
    expect(await screen.findByText("Looking at your prices and details…")).toBeInTheDocument();
    // Both are read at once: each is said in its turn, then what comes after them.
    expect(await screen.findByText("Reading “Classic tote”…", undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(await screen.findByText("Putting the answer together…", undefined, { timeout: 3000 })).toBeInTheDocument();
    write(["text", { text: "A reel of the tote." }]);
    expect(await screen.findByText("A reel of the tote.")).toBeInTheDocument();
    expect(screen.queryByText("Putting the answer together…")).not.toBeInTheDocument();
    write(["preparing", { what: "work", kind: null }]);
    expect(await screen.findByText("Preparing the work…")).toBeInTheDocument();
    write(["preparing", { what: "work", kind: "video_work" }]);
    expect(await screen.findByText("Planning the video…")).toBeInTheDocument();
    expect(screen.getByText("A reel of the tote.")).toBeInTheDocument();
    messages = [saved, { ...reply, id: "m4", content: "A reel of the tote." }];
    write(["done", messages[1]]);
    end();
    await waitFor(() => expect(screen.queryByText("Planning the video…")).not.toBeInTheDocument());
  });

  it("a reply that failed after some of it was charged does not say that nothing was", async () => {
    mockApi({ [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({}), { ...reply, content: "", status: "failed", credits: 12 }] }) });
    await page();
    expect(await screen.findByText(/did not come through, after some of the work/)).toBeInTheDocument();
    expect(screen.queryByText(/Nothing was charged/)).not.toBeInTheDocument();
  });

  it("tells the page after an exchange, so what it shows beside the chat is read again", async () => {
    const onExchange = vi.fn();
    mockApi({
      [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({}), reply] }),
      [`POST ${base}/c1/messages`]: () => ok(message({ id: "m3", content: "More" }), 201),
      [`POST ${base}/c1/reply`]: () => ({ status: 200, raw: sse(["done", reply]) }),
      "GET /v1/auth/me": () => ok({}),
    });
    await renderWithRouter(
      <ChatPage
        workspaceId="w1"
        conversationId="c1"
        account={meAccount()}
        access={open}
        onExchange={onExchange}
      />,
      "/w/w1/campaigns/k1",
    );
    const box = await screen.findByRole("textbox", { name: "Message" });
    fireEvent.change(box, { target: { value: "More" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(onExchange).toHaveBeenCalled());
  });

  it("shows a refusal, and keeps the chat readable while chat is closed", async () => {
    mockApi({
      [`GET ${base}/c1`]: () => ok({ conversation, messages: [message({})] }),
    });
    await page({ ...open, replies: "closed" });
    expect(await screen.findByText("Ideas for spring?")).toBeInTheDocument();
    expect(await screen.findByText("Chat isn't open yet.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message" })).toBeDisabled();
  });

  it("says when credits are used up, offering the owner more", async () => {
    mockApi({ [`GET ${base}/c1`]: empty, "GET /v1/accounts/a1/add-ons": () => ok(meAddOns()), "GET /v1/accounts/a1/lines": () => ok(meLines()) });
    const usedUp = meUsage({
      credits: { unlimited: false, allowance: 100, monthly: 0, packs: 0, low: true, nextResetAt: null },
    });
    await page(open, meAccount({ usage: usedUp }));
    expect(await screen.findByText("Your AI credits are used up.")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Top up once" })).toHaveAttribute(
      "href",
      "/accounts/a1/billing?buy=aiCredits",
    );
    expect(screen.getByRole("textbox", { name: "Message" })).toBeDisabled();
  });

  it("shows why sending was refused", async () => {
    mockApi({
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
    mockApi({ [`GET ${base}/c1`]: empty });
    await page();
    expect(await screen.findByText("فريقك يعملك إيه؟")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "رسالة" })).toBeInTheDocument();
  });

  it("shows above the composer what another part of the workspace hands it", async () => {
    mockApi({ [`GET ${base}/c1`]: empty });
    await renderWithRouter(<ChatPage workspaceId="w1" conversationId="c1" account={meAccount()} access={open} aboveComposer={<a href="/tasks">2 tasks wait for you</a>} />, "/w/w1/chat");
    expect(await screen.findByRole("link", { name: "2 tasks wait for you" })).toBeInTheDocument();
  });
});
