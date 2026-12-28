import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emitRealtime } from "@/lib/realtime";
import { meAccount } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter, sse } from "@/test/render";
import { ChatsPage } from "./chats.page";

const base = "/v1/workspaces/w1/chat/conversations";
const access = { replies: "open", role: "chat", briefReady: true, pictures: false, maxPictures: 4, voice: false };
const chat = (id: string, title: string, extra: object = {}) => ({ id, title, campaignId: null, summary: "", compactedAt: null, canEdit: true, createdAt: "2026-01-10T09:00:00.000Z", updatedAt: "2026-01-10T09:00:00.000Z", ...extra });
const list = (items: object[], nextCursor: string | null = null) => ok({ ...access, items, nextCursor });
const userMessage = (id: string, content: string) => ({ id, role: "user", content, status: "complete", mine: true, authorName: "Test Owner", pictures: [], choices: [], credits: null, feedback: null, proposals: [], createdAt: "2026-01-10T09:00:00.000Z" });

/** The page as the route gives it: the open chat is the one last asked for. */
function page(first: string | null = null, starter?: string) {
  const onOpen = vi.fn();
  function Harness() {
    const [open, setOpen] = useState(first);
    return (
      <ChatsPage
        workspaceId="w1"
        account={meAccount()}
        open={open}
        starter={starter}
        onOpen={(id, started) => {
          onOpen(...(started ? [id, started] : [id]));
          setOpen(id);
        }}
      />
    );
  }
  renderWithRouter(<Harness />, "/w/w1/chat");
  return onOpen;
}

/** ai-and-chat.md, Chats */
describe("ChatsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("lists the workspace's chats beside a new one, newest first, and opens one", async () => {
    mockApi({ [`GET ${base}`]: () => list([chat("c1", "Spring ideas"), chat("c2", "Winter launch", { campaignId: "k1", canEdit: false })]) });
    const onOpen = page();
    const chats = await screen.findByRole("complementary", { name: "Chats" });
    const rows = await within(chats).findAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([expect.stringContaining("Spring ideas"), expect.stringContaining("Winter launch")]);
    // A campaign's chat says so, and is changed with its campaign.
    expect(within(rows[1]!).getByText("Campaign")).toBeInTheDocument();
    expect(within(rows[1]!).queryByRole("button", { name: /More for/ })).not.toBeInTheDocument();
    // No chat open: the new one waits for its first message.
    expect(screen.getByRole("heading", { name: "What can your team do for you?" })).toBeInTheDocument();
    fireEvent.click(within(rows[0]!).getByRole("button", { name: /^Spring ideas/ }));
    expect(onOpen).toHaveBeenCalledWith("c1");
  });

  it("says in brief what can be asked for, without what is off", async () => {
    mockApi({ [`GET ${base}`]: () => list([]), "GET /v1/flags": () => ok({ ai_video: false, sites: true }) });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "What the chat can do" }));
    const help = await screen.findByRole("dialog", { name: "What the chat can do" });
    expect(within(help).getByText("Plan a campaign")).toBeInTheDocument();
    expect(within(help).getByText("Your store")).toBeInTheDocument();
    await waitFor(() => expect(within(help).queryByText("Short videos")).not.toBeInTheDocument());
  });

  it("starts a chat with the first message, shows it as the open one, and streams its answer", async () => {
    const started = { conversation: chat("c9", "Ideas for spring"), messages: [userMessage("m1", "Ideas for spring")] };
    let sent: unknown;
    const answered = { ...userMessage("m2", "Three ideas"), role: "assistant", mine: false, authorName: null };
    let replied = false;
    mockApi({
      [`GET ${base}`]: () => list([]),
      [`POST ${base}`]: async (request) => {
        sent = await request.json();
        return ok(started, 201);
      },
      [`GET ${base}/c9`]: () => ok({ ...started, messages: replied ? [...started.messages, answered] : started.messages }),
      [`POST ${base}/c9/reply`]: () => {
        replied = true;
        return { status: 200, raw: sse(["text", { text: "Three ideas" }], ["done", answered]) };
      },
      "GET /v1/auth/me": () => ok({}),
    });
    const onOpen = page();
    expect(await screen.findByText("No chats yet. Start one: your team answers from your brief.")).toBeInTheDocument();
    const box = screen.getByRole("textbox", { name: "Message" });
    fireEvent.change(box, { target: { value: "Ideas for spring" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(await screen.findByText("Three ideas")).toBeInTheDocument();
    expect(sent).toEqual({ content: "Ideas for spring" });
    expect(onOpen).toHaveBeenCalledWith("c9", true);
  });

  it("a new chat's composer opens with the words it was led here with, ready to send", async () => {
    const requests = mockApi({ [`GET ${base}`]: () => list([chat("c1", "Spring ideas")]) });
    page(null, "I want to start a campaign. The goal: Winter launch");
    const box = await screen.findByRole("textbox", { name: "Message" });
    expect(box).toHaveValue("I want to start a campaign. The goal: Winter launch");
    expect(box).toHaveFocus();
    // Nothing was sent: the person reads it and sends it.
    expect(screen.getByRole("heading", { name: "What can your team do for you?" })).toBeInTheDocument();
    expect(requests.every((r) => r.method === "GET")).toBe(true);
  });

  it("an open chat's composer does not take those words", async () => {
    mockApi({ [`GET ${base}`]: () => list([chat("c1", "Spring ideas")]), [`GET ${base}/c1`]: () => ok({ conversation: chat("c1", "Spring ideas"), messages: [] }) });
    page("c1", "I want to start a campaign. The goal: Winter launch");
    expect(await screen.findByRole("textbox", { name: "Message" })).toHaveValue("");
  });

  it("searches by name, and says when nothing matches with the way back", async () => {
    const asked: string[] = [];
    mockApi({
      [`GET ${base}`]: (request) => {
        const q = new URL(request.url).searchParams.get("q") ?? "";
        asked.push(q);
        return list(q ? [] : [chat("c1", "Spring ideas")]);
      },
    });
    page();
    await screen.findByText("Spring ideas");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search chats" }), { target: { value: "summer" } });
    expect(await screen.findByText("No chat has that name.")).toBeInTheDocument();
    expect(asked).toContain("summer");
    fireEvent.click(screen.getByRole("button", { name: "Clear the search" }));
    expect(await screen.findByText("Spring ideas")).toBeInTheDocument();
  });

  it("looking for a chat closes nothing: the open one stays as it is, with what was being typed, also when the search fails", async () => {
    let fails = false;
    mockApi({
      [`GET ${base}`]: (request) => {
        const q = new URL(request.url).searchParams.get("q");
        return q && fails ? apiError(403, "forbidden") : list(q ? [] : [chat("c1", "Spring ideas")]);
      },
      [`GET ${base}/c1`]: () => ok({ conversation: chat("c1", "Spring ideas"), messages: [userMessage("m1", "Ideas for spring?"), { ...userMessage("m2", "Three ideas"), role: "assistant", mine: false, authorName: null }], replying: false }),
    });
    page("c1");
    const box = await screen.findByRole("textbox", { name: "Message" });
    fireEvent.change(box, { target: { value: "half a thought" } });
    const searchFor = (value: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Search chats" }), { target: { value } });
    searchFor("summer");
    // While it is looked for, and once nothing was found.
    expect(screen.getByText("Three ideas")).toBeInTheDocument();
    expect(await screen.findByText("No chat has that name.")).toBeInTheDocument();
    expect(screen.getByText("Three ideas")).toBeInTheDocument();
    fails = true;
    searchFor("autumn");
    expect(await screen.findByText(/Your chats did not load\./)).toBeInTheDocument();
    expect(screen.getByText("Three ideas")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message" })).toBe(box);
    expect(box).toHaveValue("half a thought");
  });

  it("what someone else writes shows without reloading, in the open chat and in the list", async () => {
    let more = false;
    const said = [userMessage("m1", "Ideas for spring?")];
    mockApi({
      [`GET ${base}`]: () => list([chat("c1", "Spring ideas"), ...(more ? [chat("c2", "Winter launch")] : [])]),
      [`GET ${base}/c1`]: () => ok({ conversation: chat("c1", "Spring ideas"), messages: more ? [...said, { ...userMessage("m2", "And for Eid?"), mine: false, authorName: "Test Teammate" }] : said, replying: more }),
    });
    page("c1");
    expect(await screen.findByText("Ideas for spring?")).toBeInTheDocument();
    more = true;
    // Another workspace's is not this one's.
    act(() => emitRealtime("team-chat.changed", { workspaceId: "w2", conversationId: "c1" }));
    expect(screen.queryByText("Test Teammate")).not.toBeInTheDocument();
    act(() => emitRealtime("team-chat.changed", { workspaceId: "w1", conversationId: "c1" }));
    expect(await screen.findByText("Test Teammate")).toBeInTheDocument();
    expect(screen.getByText("Writing the reply…")).toBeInTheDocument();
    expect(await screen.findByText("Winter launch")).toBeInTheDocument();
  });

  it("renames and deletes a chat from its row; deleting the open one shows a new chat", async () => {
    let title = "Spring ideas";
    let gone = false;
    const sent: unknown[] = [];
    mockApi({
      [`GET ${base}`]: () => list(gone ? [] : [chat("c1", title)]),
      [`GET ${base}/c1`]: () => ok({ conversation: chat("c1", title), messages: [] }),
      [`PATCH ${base}/c1`]: async (request) => {
        const body = (await request.json()) as { title: string };
        sent.push(body);
        title = body.title;
        return ok(chat("c1", title));
      },
      [`DELETE ${base}/c1`]: () => {
        gone = true;
        return { status: 204 };
      },
    });
    const onOpen = page("c1");
    const chats = await screen.findByRole("complementary", { name: "Chats" });
    fireEvent.pointerDown(await within(chats).findByRole("button", { name: "More for Spring ideas" }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Rename" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename this chat" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "  Spring   plans " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(chats).findByText("Spring plans")).toBeInTheDocument();
    expect(sent).toEqual([{ title: "Spring plans" }]);

    fireEvent.pointerDown(within(chats).getByRole("button", { name: "More for Spring plans" }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete this chat?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(null));
  });

  it("groups the chats by day, and the list can be hidden and brought back", async () => {
    const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    mockApi({ [`GET ${base}`]: () => list([chat("c1", "Spring ideas", { updatedAt: new Date().toISOString() }), chat("c2", "Winter launch", { updatedAt: daysAgo(3) }), chat("c3", "Old plans", { updatedAt: daysAgo(40) })]) });
    page();
    const chats = await screen.findByRole("complementary", { name: "Chats" });
    expect(within(await within(chats).findByRole("region", { name: "Today" })).getByText("Spring ideas")).toBeInTheDocument();
    expect(within(within(chats).getByRole("region", { name: "Previous 7 days" })).getByText("Winter launch")).toBeInTheDocument();
    expect(within(within(chats).getByRole("region", { name: "Earlier" })).getByText("Old plans")).toBeInTheDocument();
    expect(within(chats).queryByRole("region", { name: "Yesterday" })).not.toBeInTheDocument();
    // Hidden: the choice is kept on this device, and the way back is beside the conversation.
    expect(chats).toHaveClass("lg:flex");
    fireEvent.click(within(chats).getByRole("button", { name: "Hide the list" }));
    expect(chats).not.toHaveClass("lg:flex");
    expect(window.localStorage.getItem("orvistra.chat.list-folded")).toBe("1");
    fireEvent.click(screen.getAllByRole("button", { name: "Chats" })[0]!);
    expect(chats).toHaveClass("lg:flex");
  });

  it("says when the chats did not load, and reads them again", async () => {
    let fails = true;
    mockApi({ [`GET ${base}`]: () => (fails ? apiError(403, "forbidden") : list([chat("c1", "Spring ideas")])) });
    page();
    // In the list, which is all there is on a phone's list screen, and where the chat would be: never a blank page.
    expect(await screen.findAllByText(/Your chats did not load\./)).toHaveLength(2);
    expect(within(screen.getByRole("complementary", { name: "Chats" })).getByRole("alert").closest(".lg\\:hidden")).not.toBeNull();
    fails = false;
    fireEvent.click(screen.getAllByRole("button", { name: "Try again" }).at(-1)!);
    expect(await screen.findByText("Spring ideas")).toBeInTheDocument();
    expect(await screen.findByRole("textbox", { name: "Message" })).toBeInTheDocument();
    expect(screen.queryByText(/Your chats did not load\./)).not.toBeInTheDocument();
  });

  it("speaks Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => list([]) });
    page();
    expect(await screen.findByRole("complementary", { name: "المحادثات" })).toBeInTheDocument();
    expect(within(screen.getByRole("complementary", { name: "المحادثات" })).getByRole("button", { name: "محادثة جديدة" })).toBeInTheDocument();
  });
});
