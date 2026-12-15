import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { RoomPage } from "./room.page";

const base = "/v1/workspaces/w1/team";
const IDS = ["strategist", "copywriter", "social", "designer"] as const;
/** The team as the API answers it: everyone, but those let go. */
const NONE = { inReview: 0, working: 0, queued: 0, waiting: 0, failed: 0 };
const team = (gone: string[] = [], canHire = true, tasks: Record<string, object> = {}) => ok({ canHire, roles: IDS.map((id) => ({ id, hired: !gone.includes(id), tasks: { ...NONE, ...tasks[id] } })) });
const campaigns = () => ok({ replies: "open", briefReady: true, pictures: false, maxPictures: 4, campaigns: [] });
const said = (id: string, role: "user" | "assistant", content: string, choices: string[] = []) => ({ id, role, content, choices, credits: role === "user" ? null : 2, createdAt: "2026-01-12T09:00:00.000Z" });

// jsdom draws no 3D, so the page shows the room as its plain list: the same buttons, the same choices.
const page = () => renderWithRouter(<RoomPage workspaceId="w1" />, "/w/w1/team");
const open = async (label: string) => fireEvent.click(await screen.findByRole("button", { name: label }));

describe("RoomPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows everyone on the team, and marks who was let go", async () => {
    mockApi({ [`GET ${base}`]: () => team(["designer"]) });
    await page();
    const room = await screen.findByRole("region", { name: "The team room" });
    expect(within(room).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Open the Strategist", "Open the Copywriter", "Open the Social manager", "Open the Designer, who was let go"]);
    // Neither role that does not exist is shown.
    expect(screen.queryByText("Web builder")).not.toBeInTheDocument();
    expect(screen.queryByText("Analyst")).not.toBeInTheDocument();
  });

  it("says on each person where their tasks are, and offers the review first", async () => {
    mockApi({ [`GET ${base}`]: () => team([], true, { copywriter: { inReview: 2, queued: 1 }, social: { working: 1 }, designer: { waiting: 1, failed: 1 } }) });
    await page();
    const room = await screen.findByRole("region", { name: "The team room" });
    expect(within(room).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Open the Strategist",
      "Open the Copywriter: 2 to review, 1 queued",
      "Open the Social manager: Working on 1",
      "Open the Designer: 1 waiting, 1 failed",
    ]);
    const copywriter = within(room).getByRole("button", { name: /Open the Copywriter/ });
    expect(within(copywriter).getByText("2 to review")).toBeInTheDocument();
    expect(within(copywriter).getByText("1 queued")).toBeInTheDocument();
    fireEvent.click(copywriter);
    const dialog = await screen.findByRole("dialog", { name: "Copywriter" });
    expect(within(dialog).getByText("2 to review")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Review the Copywriter's work" })).toBeInTheDocument();
  });

  it("choosing someone offers to talk to them, see their work, and let them go", async () => {
    const requests = mockApi({ [`GET ${base}`]: () => team(), [`DELETE ${base}/roles/social`]: () => team(["social"]), [`PUT ${base}/roles/social`]: () => team() });
    await page();
    await open("Open the Social manager");
    const person = await screen.findByRole("dialog", { name: "Social manager" });
    expect(within(person).getByText("On your team")).toBeInTheDocument();
    expect(within(person).getByRole("button", { name: "Talk to the Social manager" })).toBeInTheDocument();
    expect(within(person).getByRole("button", { name: "See the Social manager's work" })).toBeInTheDocument();

    fireEvent.click(within(person).getByRole("button", { name: "Let the Social manager go" }));
    // Let go: nobody to talk to, their work stays readable, and they can be hired back.
    fireEvent.click(await within(person).findByRole("button", { name: "Hire the Social manager back" }));
    expect(within(person).queryByRole("button", { name: "Talk to the Social manager" })).not.toBeInTheDocument();
    await within(person).findByRole("button", { name: "Let the Social manager go" });
    expect(requests.filter((r) => r.method !== "GET").map((r) => r.method)).toEqual(["DELETE", "PUT"]);
  });

  it("a member sees who is on the team but cannot change it", async () => {
    mockApi({ [`GET ${base}`]: () => team([], false) });
    await page();
    await open("Open the Designer");
    const person = await screen.findByRole("dialog", { name: "Designer" });
    expect(within(person).queryByRole("button", { name: "Let the Designer go" })).not.toBeInTheDocument();
    expect(within(person).getByText(/owner and admins choose/)).toBeInTheDocument();
    // They can still talk to them and see their work.
    expect(within(person).getByRole("button", { name: "Talk to the Designer" })).toBeInTheDocument();
  });

  it("says why when letting someone go was refused", async () => {
    mockApi({ [`GET ${base}`]: () => team(), [`DELETE ${base}/roles/designer`]: () => apiError(403, "forbidden") });
    await page();
    await open("Open the Designer");
    const person = await screen.findByRole("dialog", { name: "Designer" });
    fireEvent.click(within(person).getByRole("button", { name: "Let the Designer go" }));
    expect(await within(person).findByRole("alert")).toBeInTheDocument();
    expect(within(person).getByRole("button", { name: "Let the Designer go" })).toBeInTheDocument();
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
      let answer: (value: ReturnType<typeof ok>) => void = () => undefined;
      const requests = mockApi({
        [`GET ${base}`]: () => team(),
        "GET /v1/workspaces/w1/campaigns": campaigns,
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
      expect(within(log).getByText("The Copywriter is writing")).toBeInTheDocument();

      answer(ok({ message: said("m1", "user", "A headline for the winter sets?"), reply: said("m2", "assistant", "**Warm hands**, warm hearts.") }));
      expect(await within(log).findByText("Warm hands")).toBeInTheDocument();
      expect(within(log).queryByText("The Copywriter is writing")).not.toBeInTheDocument();
      expect(within(log).getAllByText("A headline for the winter sets?")).toHaveLength(1);
      await waitFor(() => expect(box).toHaveValue(""));
      // The general conversation: no campaign was sent.
      expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ content: "A headline for the winter sets?" });
    });

    it("shows the conversation so far; when no answer comes it says why and keeps the question", async () => {
      mockApi({
        [`GET ${base}`]: () => team(),
        "GET /v1/workspaces/w1/campaigns": campaigns,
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
      expect(within(dialog).queryByText("The Copywriter is writing")).not.toBeInTheDocument();
    });

    it("an answer that asks for a choice offers its answers; picking one asks it", async () => {
      const requests = mockApi({
        [`GET ${base}`]: () => team(),
        "GET /v1/workspaces/w1/campaigns": campaigns,
        [`GET ${base}/roles/copywriter/chat`]: () => ok({ messages: [said("m1", "user", "A page for the sets"), said("m2", "assistant", "Long or short?", ["A long page", "A short page"])] }),
        [`POST ${base}/roles/copywriter/chat`]: () => ok({ message: said("m3", "user", "A short page"), reply: said("m4", "assistant", "Short it is.") }),
      });
      const dialog = await talk();
      const answers = await within(dialog).findByRole("list", { name: "Quick answers" });
      fireEvent.click(within(answers).getByRole("button", { name: "A short page" }));
      expect(await within(dialog).findByText("Short it is.")).toBeInTheDocument();
      expect(within(dialog).queryByRole("list", { name: "Quick answers" })).not.toBeInTheDocument();
      expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ content: "A short page" });
    });

    it("says when the conversation did not load, and reads it again on request", async () => {
      let fail = true;
      mockApi({ [`GET ${base}`]: () => team(), "GET /v1/workspaces/w1/campaigns": campaigns, [`GET ${base}/roles/copywriter/chat`]: () => (fail ? apiError(403, "forbidden") : ok({ messages: [] })) });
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
    const draft = { version: 1, text: "Give warmth this winter.", fileId: null, pictures: [], createdAt: "2026-01-12T09:00:00.000Z" };
    const output = { taskId: "t1", role: "copywriter", campaignId: "c1", campaignTitle: "Winter launch", what: "A landing page for the gift sets", status: "in_review", error: null, changeNote: null, draft, updatedAt: "2026-01-12T09:00:00.000Z" };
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
        [`GET ${base}`]: () => team([], true, { copywriter: { inReview: status === "in_review" ? 1 : 0 } }),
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
      expect(within(set).getByRole("link", { name: /Picture 1: A banner/ })).toHaveAttribute("href", expect.stringContaining("/v1/workspaces/w1/files/f1/content"));
      expect(within(set).getAllByRole("listitem").map((item) => item.querySelector("p")?.textContent)).toEqual(["For posts 1, 4 · Portrait", "For post 2 · Tall", "Wide"]);
      expect(within(dialog).getByText("Made from these descriptions")).toBeInTheDocument();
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
