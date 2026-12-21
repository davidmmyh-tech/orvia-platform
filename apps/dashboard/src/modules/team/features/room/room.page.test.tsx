import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter, sse } from "@/test/render";
import { RoomPage } from "./room.page";

const base = "/v1/workspaces/w1/team";
const IDS = ["strategist", "copywriter", "social", "designer", "product"] as const;
/** The team as the API answers it: everyone, with where their tasks are. */
const NONE = { inReview: 0, working: 0, queued: 0, waiting: 0, failed: 0 };
/** What each role can do, as the API says it. */
const CAN: Record<(typeof IDS)[number], string[]> = { strategist: ["lead_chat", "talk"], copywriter: ["plan_tasks", "talk"], social: ["plan_tasks", "talk"], designer: ["plan_tasks", "talk"], product: ["direct_work", "talk"] };
const team = (tasks: Record<string, object> = {}, can: Record<string, string[]> = CAN) => ok({ roles: IDS.map((id) => ({ id, team: "marketing", abilities: can[id], tasks: { ...NONE, ...tasks[id] } })) });
const campaign = { id: "k1", title: "Winter launch", goal: "Winter launch", conversationId: "c1", state: "draft", summary: "", creditsUsed: 12, startedByName: "Test Owner", canDelete: true, createdAt: "2026-01-10T09:00:00.000Z", updatedAt: "2026-01-12T09:00:00.000Z" };
const campaigns = (list: object[] = []) => ok({ replies: "open", lead: "strategist", briefReady: true, pictures: false, maxPictures: 4, campaigns: list });
const said = (id: string, role: "user" | "assistant", content: string, choices: string[] = []) => ({ id, role, content, choices, credits: role === "user" ? null : 2, createdAt: "2026-01-12T09:00:00.000Z" });

// jsdom draws no 3D, so the page shows the room as its plain list: the same buttons, the same choices.
const page = () => renderWithRouter(<RoomPage workspaceId="w1" />, "/w/w1/team");
const open = async (label: string) => fireEvent.click(await screen.findByRole("button", { name: label }));

describe("RoomPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows everyone on the team", async () => {
    mockApi({ [`GET ${base}`]: () => team() });
    await page();
    const room = await screen.findByRole("region", { name: "The team room" });
    expect(within(room).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Open the Strategist", "Open the Copywriter", "Open the Social manager", "Open the Designer", "Open the Product designer"]);
    // A role that does not exist is not shown.
    expect(screen.queryByText("Analyst")).not.toBeInTheDocument();
  });

  it("the Web designer's work is the store's site and a campaign's landing page: the way to its editor, and its tasks", async () => {
    const at = "2026-01-12T09:00:00.000Z";
    const landingPage = { taskId: "t1", role: "web", campaignId: "c1", campaignTitle: "Winter launch", what: "A landing page", status: "in_review", error: null, changeNote: null, make: null, sourceFileIds: [], cleanFileIds: [], full: false, changePicture: null, draft: { version: 1, text: "Gift sets", fileId: null, pageId: "p1", preview: false, pictures: [], createdAt: at }, updatedAt: at };
    mockApi({ [`GET ${base}`]: () => ok({ roles: [{ id: "web", team: "marketing", abilities: ["draft_site", "plan_tasks", "talk"], tasks: { ...NONE, inReview: 1 } }] }), [`GET ${base}/roles/web/outputs`]: () => ok({ outputs: [landingPage] }) });
    await page();
    await open("Open the Web designer: 1 to review");
    const person = await screen.findByRole("dialog", { name: "Web designer" });
    expect(within(person).getByText(/Drafts your store's site from your brief/)).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "Open your site's editor" })).toHaveAttribute("href", "/w/w1/website/editor");
    expect(within(person).getByRole("button", { name: "Talk to the Web designer" })).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "View work history" })).toBeInTheDocument();
    fireEvent.click(within(person).getByRole("button", { name: "Review the Web designer's work" }));
    // A landing page is looked at, and published, on its own page.
    expect(await screen.findByRole("link", { name: "Open the page" })).toHaveAttribute("href", "/w/w1/website/pages/p1");
  });

  it("the Store manager's work is the store's products: the way to them and talking, with no tasks or history of its own", async () => {
    mockApi({ [`GET ${base}`]: () => ok({ roles: [{ id: "store", team: "marketing", abilities: ["draft_product", "talk"], tasks: NONE }] }) });
    await page();
    await open("Open the Store manager");
    const person = await screen.findByRole("dialog", { name: "Store manager" });
    expect(within(person).getByText(/Turns what you tell it into a product ready for your store/)).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "Open your products" })).toHaveAttribute("href", "/w/w1/products");
    expect(within(person).getByRole("button", { name: "Talk to the Store manager" })).toBeInTheDocument();
    expect(within(person).queryByRole("button", { name: /work/ })).not.toBeInTheDocument();
    expect(within(person).queryByRole("link", { name: "View work history" })).not.toBeInTheDocument();
  });

  it("says on each person where their tasks are, and offers the review first", async () => {
    mockApi({ [`GET ${base}`]: () => team({ copywriter: { inReview: 2, queued: 1 }, social: { working: 1 }, designer: { waiting: 1, failed: 1 } }) });
    await page();
    const room = await screen.findByRole("region", { name: "The team room" });
    expect(within(room).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Open the Strategist",
      "Open the Copywriter: 2 to review, 1 queued",
      "Open the Social manager: Working on 1",
      "Open the Designer: 1 waiting, 1 failed",
      "Open the Product designer",
    ]);
    const copywriter = within(room).getByRole("button", { name: /Open the Copywriter/ });
    expect(within(copywriter).getByText("2 to review")).toBeInTheDocument();
    expect(within(copywriter).getByText("1 queued")).toBeInTheDocument();
    fireEvent.click(copywriter);
    const dialog = await screen.findByRole("dialog", { name: "Copywriter" });
    expect(within(dialog).getByText("2 to review")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Review the Copywriter's work" })).toBeInTheDocument();
  });

  it("choosing someone offers to talk to them, see their work and open their work history; nobody is let go", async () => {
    const requests = mockApi({ [`GET ${base}`]: () => team() });
    await page();
    await open("Open the Social manager");
    const person = await screen.findByRole("dialog", { name: "Social manager" });
    expect(within(person).getByRole("button", { name: "Talk to the Social manager" })).toBeInTheDocument();
    expect(within(person).getByRole("button", { name: "See the Social manager's work" })).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "View work history" })).toHaveAttribute("href", "/w/w1/team/social/work");
    expect(within(person).queryByRole("button", { name: /Let .* go|Hire/ })).not.toBeInTheDocument();
    expect(requests.every((r) => r.method === "GET")).toBe(true);
  });

  it("the Product designer's work is its studio: the way there, talking, and its history", async () => {
    mockApi({ [`GET ${base}`]: () => team({ product: { inReview: 1 } }) });
    await page();
    await open("Open the Product designer: 1 to review");
    const person = await screen.findByRole("dialog", { name: "Product designer" });
    expect(within(person).getByRole("link", { name: "Review in the product studio" })).toHaveAttribute("href", "/w/w1/team/product");
    expect(within(person).getByRole("button", { name: "Talk to the Product designer" })).toBeInTheDocument();
    expect(within(person).getByRole("link", { name: "View work history" })).toHaveAttribute("href", "/w/w1/team/product/work");
    expect(within(person).queryByRole("button", { name: /See the Product designer's work/ })).not.toBeInTheDocument();
  });

  it("offers what the API says a role can do, whoever the role is", async () => {
    // The API's answer decides, not the role's id: here the Copywriter cannot be talked to, and the Product designer is no longer asked directly.
    mockApi({ [`GET ${base}`]: () => team({}, { ...CAN, copywriter: ["plan_tasks"], product: ["plan_tasks", "talk"] }) });
    await page();
    await open("Open the Copywriter");
    const copywriter = await screen.findByRole("dialog", { name: "Copywriter" });
    expect(within(copywriter).queryByRole("button", { name: "Talk to the Copywriter" })).not.toBeInTheDocument();
    expect(within(copywriter).getByRole("button", { name: "See the Copywriter's work" })).toBeInTheDocument();
    fireEvent.keyDown(copywriter, { key: "Escape" });
    await open("Open the Product designer");
    const product = await screen.findByRole("dialog", { name: "Product designer" });
    expect(within(product).queryByRole("link", { name: /product studio/ })).not.toBeInTheDocument();
    expect(within(product).getByRole("button", { name: "See the Product designer's work" })).toBeInTheDocument();
  });

  it("the role that leads the campaign chats has no tasks to review: its window says where its work is", async () => {
    mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/strategist/outputs`]: () => ok({ outputs: [] }) });
    await page();
    await open("Open the Strategist");
    fireEvent.click(await screen.findByRole("button", { name: "See the Strategist's work" }));
    expect(await screen.findByText("Your Strategist leads each campaign's chat and writes its plan. Open a campaign to see them.")).toBeInTheDocument();
  });

  it("says when the team did not load, and reads it again on request", async () => {
    let fail = true;
    mockApi({ [`GET ${base}`]: () => (fail ? apiError(403, "forbidden") : team()) });
    await page();
    expect(await screen.findByText("Your team did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Open the Strategist" })).toBeInTheDocument();
  });

  describe("talking to someone", () => {
    const talk = async () => {
      await page();
      await open("Open the Copywriter");
      fireEvent.click(await screen.findByRole("button", { name: "Talk to the Copywriter" }));
      return screen.findByRole("dialog", { name: "Talk to the Copywriter" });
    };

    it("starts empty, saying what they are good at; a question shows at once and the answer follows", async () => {
      let answer: (value: { status: number; raw: string }) => void = () => undefined;
      const requests = mockApi({
        [`GET ${base}`]: () => team(),
        "GET /v1/workspaces/w1/campaigns": () => campaigns(),
        [`GET ${base}/roles/copywriter/chat`]: () => ok({ messages: [] }),
        [`POST ${base}/roles/copywriter/chat`]: () => new Promise((resolve) => (answer = resolve)),
      });
      const dialog = await talk();
      expect(await within(dialog).findByText(/Ask your Copywriter about pages/)).toBeInTheDocument();
      const box = within(dialog).getByRole("textbox", { name: "Your message" });
      expect(within(dialog).getByRole("button", { name: "Send" })).toBeDisabled();

      fireEvent.change(box, { target: { value: "  A headline for the winter sets?  " } });
      fireEvent.keyDown(box, { key: "Enter" });
      const log = within(dialog).getByRole("log", { name: "The conversation" });
      expect(await within(log).findByText("A headline for the winter sets?")).toBeInTheDocument();
      // Until the first words arrive: the mark and "Thinking…".
      expect(within(within(log).getByRole("status")).getByText("Thinking…")).toBeInTheDocument();

      // The answer comes as it is written, then as saved.
      answer({ status: 200, raw: sse(["text", { text: "**Warm hands**, " }], ["text", { text: "warm hearts." }], ["done", { message: said("m1", "user", "A headline for the winter sets?"), reply: said("m2", "assistant", "**Warm hands**, warm hearts.") }]) });
      expect(await within(log).findByText("Warm hands")).toBeInTheDocument();
      await waitFor(() => expect(within(log).queryByText("Thinking…")).not.toBeInTheDocument());
      expect(within(log).getAllByText("A headline for the winter sets?")).toHaveLength(1);
      await waitFor(() => expect(box).toHaveValue(""));
      // The general conversation: no campaign was sent.
      expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ content: "A headline for the winter sets?" });
    });

    it("shows the conversation so far; when no answer comes it says why and keeps the question", async () => {
      mockApi({
        [`GET ${base}`]: () => team(),
        "GET /v1/workspaces/w1/campaigns": () => campaigns(),
        [`GET ${base}/roles/copywriter/chat`]: () => ok({ messages: [said("m1", "user", "Earlier question"), said("m2", "assistant", "Earlier answer")] }),
        [`POST ${base}/roles/copywriter/chat`]: () => apiError(402, "credits_exhausted"),
      });
      const dialog = await talk();
      expect(await within(dialog).findByText("Earlier answer")).toBeInTheDocument();
      const box = within(dialog).getByRole("textbox", { name: "Your message" });
      fireEvent.change(box, { target: { value: "One more" } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
      expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
      expect(box).toHaveValue("One more");
      expect(within(dialog).queryByText("Thinking…")).not.toBeInTheDocument();
    });

    it("an answer that breaks off while it is written is taken back: the page says why and keeps the question", async () => {
      mockApi({
        [`GET ${base}`]: () => team(),
        "GET /v1/workspaces/w1/campaigns": () => campaigns(),
        [`GET ${base}/roles/copywriter/chat`]: () => ok({ messages: [] }),
        [`POST ${base}/roles/copywriter/chat`]: () => ({ status: 200, raw: sse(["text", { text: "Half an" }], ["failed", { errorCode: "ai_unavailable" }]) }),
      });
      const dialog = await talk();
      const box = await within(dialog).findByRole("textbox", { name: "Your message" });
      fireEvent.change(box, { target: { value: "One more" } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
      expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
      expect(box).toHaveValue("One more");
      expect(within(dialog).queryByText("Half an")).not.toBeInTheDocument();
    });

    it("an answer that asks for a choice offers its answers; picking one asks it", async () => {
      const requests = mockApi({
        [`GET ${base}`]: () => team(),
        "GET /v1/workspaces/w1/campaigns": () => campaigns(),
        [`GET ${base}/roles/copywriter/chat`]: () => ok({ messages: [said("m1", "user", "A page for the sets"), said("m2", "assistant", "Long or short?", ["A long page", "A short page"])] }),
        [`POST ${base}/roles/copywriter/chat`]: () => ({ status: 200, raw: sse(["done", { message: said("m3", "user", "A short page"), reply: said("m4", "assistant", "Short it is.") }]) }),
      });
      const dialog = await talk();
      const answers = await within(dialog).findByRole("list", { name: "Quick answers" });
      fireEvent.click(within(answers).getByRole("button", { name: "A short page" }));
      expect(await within(dialog).findByText("Short it is.")).toBeInTheDocument();
      expect(within(dialog).queryByRole("list", { name: "Quick answers" })).not.toBeInTheDocument();
      expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ content: "A short page" });
    });

    it("the Strategist leads each campaign's chat: about a campaign there is no second conversation, only the way to that chat", async () => {
      const requests = mockApi({
        [`GET ${base}`]: () => team(),
        "GET /v1/workspaces/w1/campaigns": () => campaigns([campaign]),
        [`GET ${base}/roles/strategist/chat`]: () => ok({ messages: [said("m1", "user", "Where do we start?"), said("m2", "assistant", "With your best seller.")] }),
      });
      await page();
      await open("Open the Strategist");
      fireEvent.click(await screen.findByRole("button", { name: "Talk to the Strategist" }));
      const dialog = await screen.findByRole("dialog", { name: "Talk to the Strategist" });
      // About nothing in particular it talks like anyone.
      expect(await within(dialog).findByText("With your best seller.")).toBeInTheDocument();

      fireEvent.click(within(dialog).getByRole("combobox", { name: "About" }));
      fireEvent.click(await screen.findByRole("option", { name: "Winter launch" }));
      expect(await within(dialog).findByText(/The Strategist leads this campaign's own chat/)).toBeInTheDocument();
      expect(within(dialog).getByRole("link", { name: "Open the campaign" })).toHaveAttribute("href", "/w/w1/campaigns/k1");
      expect(within(dialog).queryByText("With your best seller.")).not.toBeInTheDocument();
      expect(within(dialog).getByRole("textbox", { name: "Your message" })).toBeDisabled();
      // Nothing was read about the campaign: the API has no such conversation.
      expect(requests.filter((r) => r.url.includes("/roles/strategist/chat"))).toHaveLength(1);
    });

    it("says when the conversation did not load, and reads it again on request", async () => {
      let fail = true;
      mockApi({ [`GET ${base}`]: () => team(), "GET /v1/workspaces/w1/campaigns": () => campaigns(), [`GET ${base}/roles/copywriter/chat`]: () => (fail ? apiError(403, "forbidden") : ok({ messages: [] })) });
      const dialog = await talk();
      expect(await within(dialog).findByText("The conversation did not load.")).toBeInTheDocument();
      fail = false;
      fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
      expect(await within(dialog).findByText(/Ask your Copywriter/)).toBeInTheDocument();
    });
  });

  describe("someone's work", () => {
    const work = async (role = "Copywriter") => {
      await page();
      await open(`Open the ${role}`);
      fireEvent.click(await screen.findByRole("button", { name: `See the ${role}'s work` }));
      return screen.findByRole("dialog", { name: `The ${role}'s work` });
    };
    const draft = { version: 1, text: "Give warmth this winter.", fileId: null, preview: false, pictures: [], createdAt: "2026-01-12T09:00:00.000Z" };
    const output = { taskId: "t1", role: "copywriter", campaignId: "c1", campaignTitle: "Winter launch", what: "A landing page for the gift sets", status: "in_review", error: null, changeNote: null, make: null, sourceFileIds: [], cleanFileIds: [], full: false, changePicture: null, draft, updatedAt: "2026-01-12T09:00:00.000Z" };
    const tasks = `${base}/tasks`;

    it("lists each draft with its task, campaign and where it stands", async () => {
      mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/copywriter/outputs`]: () => ok({ outputs: [output] }) });
      const dialog = await work();
      const item = (await within(dialog).findByRole("heading", { level: 3, name: "A landing page for the gift sets" })).closest("li")!;
      expect(within(item).getByText("Needs review")).toBeInTheDocument();
      expect(within(item).getByText("Give warmth this winter.")).toBeInTheDocument();
      expect(within(item).getByRole("link", { name: "Winter launch" })).toHaveAttribute("href", "/w/w1/campaigns/c1/plan");
      expect(within(item).getByText(/Draft 1 · Jan 12, 2026/)).toBeInTheDocument();
    });

    it("approves a draft in review, and the list and the room are read again", async () => {
      let status = "in_review";
      const requests = mockApi({
        [`GET ${base}`]: () => team({ copywriter: { inReview: status === "in_review" ? 1 : 0 } }),
        [`GET ${base}/roles/copywriter/outputs`]: () => ok({ outputs: [{ ...output, status }] }),
        [`POST ${tasks}/t1/approve`]: () => {
          status = "approved";
          return ok({ ...output, status });
        },
      });
      await page();
      await open("Open the Copywriter: 1 to review");
      fireEvent.click(await screen.findByRole("button", { name: "Review the Copywriter's work" }));
      const dialog = await screen.findByRole("dialog", { name: "The Copywriter's work" });
      fireEvent.click(await within(dialog).findByRole("button", { name: "Approve: A landing page for the gift sets" }));
      expect(await within(dialog).findByText("Approved")).toBeInTheDocument();
      expect(within(dialog).queryByRole("button", { name: /Approve/ })).not.toBeInTheDocument();
      expect(requests.filter((r) => r.method === "POST")).toHaveLength(1);
      // The room's count follows.
      await waitFor(() => expect(screen.getByRole("button", { name: "Open the Copywriter", hidden: true })).toBeInTheDocument());
    });

    it("says why when a draft could not be approved", async () => {
      mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/copywriter/outputs`]: () => ok({ outputs: [output] }), [`POST ${tasks}/t1/approve`]: () => apiError(409, "task_not_in_review") });
      const dialog = await work();
      fireEvent.click(await within(dialog).findByRole("button", { name: /^Approve/ }));
      expect(await within(dialog).findByText(/no longer waiting for review/)).toBeInTheDocument();
    });

    it("asks for changes with a note, which is needed; the task then shows the note", async () => {
      let sent: object | null = null;
      const requests = mockApi({
        [`GET ${base}`]: () => team(),
        [`GET ${base}/roles/copywriter/outputs`]: () => ok({ outputs: [sent ? { ...output, status: "changes_requested", changeNote: "Shorter" } : output] }),
        [`POST ${tasks}/t1/changes`]: async (request) => {
          sent = (await request.json()) as object;
          return ok({ ...output, status: "changes_requested", changeNote: "Shorter" });
        },
      });
      const dialog = await work();
      fireEvent.click(await within(dialog).findByRole("button", { name: /^Ask for changes/ }));
      fireEvent.click(within(dialog).getByRole("button", { name: "Send back" }));
      await waitFor(() => expect(within(dialog).getByLabelText("What should change?")).toHaveAttribute("aria-invalid", "true"));
      expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
      fireEvent.change(within(dialog).getByLabelText("What should change?"), { target: { value: " Shorter " } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Send back" }));
      expect(await within(dialog).findByText("Changes requested")).toBeInTheDocument();
      expect(sent).toEqual({ note: "Shorter" });
      expect(within(dialog).getByText("Shorter")).toBeInTheDocument();
      expect(within(dialog).queryByRole("button", { name: /^Approve/ })).not.toBeInTheDocument();
    });

    it("shows every picture of the Designer's set, with the posts each is for and what they were made from", async () => {
      const pictures = [
        { fileId: "f1", format: "portrait", forPosts: [1, 4] },
        { fileId: "f2", format: "tall", forPosts: [2] },
        { fileId: "f3", format: "wide", forPosts: [] },
      ];
      mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/designer/outputs`]: () => ok({ outputs: [{ ...output, role: "designer", what: "A banner", draft: { ...draft, fileId: "f1", pictures, text: "A blue banner" } }] }) });
      const dialog = await work("Designer");
      const set = await within(dialog).findByRole("list", { name: "Pictures (3)" });
      // A picture opens large, in the page.
      fireEvent.click(within(set).getByRole("button", { name: "Open Picture 2: A banner" }));
      const viewer = await screen.findByRole("dialog", { name: "Picture 2: A banner" });
      expect(within(viewer).getByRole("img", { name: "Picture 2: A banner" })).toHaveAttribute("src", expect.stringContaining("/v1/workspaces/w1/files/f2/content"));
      fireEvent.click(within(viewer).getByRole("button", { name: "Close" }));
      expect(within(set).getAllByRole("listitem").map((item) => item.querySelector("p")?.textContent)).toEqual(["For posts 1, 4 · Portrait", "For post 2 · Tall", "Wide"]);
      expect(within(dialog).getByText("Made from these descriptions")).toBeInTheDocument();
    });

    it("one picture of a set is sent back alone with its note; the whole set with the other button", async () => {
      const pictures = [
        { fileId: "f1", format: "portrait", forPosts: [1] },
        { fileId: "f2", format: "tall", forPosts: [2] },
      ];
      const sent: object[] = [];
      mockApi({
        [`GET ${base}`]: () => team(),
        [`GET ${base}/roles/designer/outputs`]: () => ok({ outputs: [{ ...output, role: "designer", what: "A banner", status: "in_review", draft: { ...draft, fileId: "f1", pictures, text: "A blue banner" } }] }),
        [`POST ${base}/tasks/${output.taskId}/changes`]: async (request) => {
          sent.push((await request.json()) as object);
          return ok({ ...output, role: "designer", status: "changes_requested", changeNote: "At night", changePicture: 2, draft: { ...draft, pictures } });
        },
      });
      const dialog = await work("Designer");
      fireEvent.click(await within(dialog).findByRole("button", { name: "Redo picture 2 with a note" }));
      fireEvent.change(within(dialog).getByLabelText("What should change in picture 2?"), { target: { value: "At night" } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Send back" }));
      await waitFor(() => expect(sent).toEqual([{ note: "At night", picture: 2 }]));
      expect(within(dialog).getByRole("button", { name: /^Ask for changes: A banner/ })).toHaveTextContent("Redo all with a note");
    });

    it("asks only for what waits for review; with none it says so, and the history is one step away", async () => {
      const requests = mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/copywriter/outputs`]: () => ok({ outputs: [] }) });
      const dialog = await work();
      expect(await within(dialog).findByText("Nothing to review right now.")).toBeInTheDocument();
      expect(new URL(requests.find((r) => r.url.includes("/outputs"))!.url).searchParams.get("status")).toBe("in_review");
      expect(within(dialog).getByRole("link", { name: "View work history" })).toHaveAttribute("href", "/w/w1/team/copywriter/work");
    });

    it("says when it did not load, and reads it again on request", async () => {
      let fail = true;
      mockApi({ [`GET ${base}`]: () => team(), [`GET ${base}/roles/copywriter/outputs`]: () => (fail ? apiError(403, "forbidden") : ok({ outputs: [] })) });
      const dialog = await work();
      expect(await within(dialog).findByText("The work did not load.")).toBeInTheDocument();
      fail = false;
      fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
      expect(await within(dialog).findByText("Nothing to review right now.")).toBeInTheDocument();
    });
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => team() });
    await page();
    await open("افتح المصمم");
    expect(await screen.findByRole("button", { name: "تحدث إلى المصمم" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "اطّلع على عمل المصمم" })).toBeInTheDocument();
  });
});
