import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { queryOptions } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { ReviewPlaceProvider } from "@/lib/review/review-place";
import { meAccount, meAddOns, meLines } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import type { ChatProposal, ChatProposalItem } from "../../shared/chat.service";
import { ProposalCard } from "./proposal-card";

const base = "/v1/workspaces/w1/chat/proposals/p1";
const item = (kind: string, role: string | null, payload: Record<string, unknown>, extra: Partial<ChatProposalItem> = {}): ChatProposalItem => ({ kind, role, payload, state: "waiting", target: null, targetId: null, targetIds: [], replaces: [], errorCode: null, ...extra });
const campaign = (extra: Partial<ChatProposalItem> = {}) => item("campaign", "chat", { goal: "Spring sale", tasks: [{ role: "web", what: "A page for the sale" }, { role: "social", what: "Three posts", waitsFor: 1 }] }, extra);
const shots = (extra: Partial<ChatProposalItem> = {}) => item("product_work", "designer", { make: "shots", fileIds: ["f1"], note: "On a marble shelf" }, extra);
/** A picture scene of a storyboard, as the Team chat proposes it. */
const scene = (fileId: string, line = "") => ({ kind: "picture", fileId, picture: null, line });
const video = (extra: Partial<ChatProposalItem> = {}) => item("video_work", "video", { shape: "tall", loop: false, note: "Slow and calm", scenes: [scene("f1"), scene("f2", "The ribbon stirs")] }, extra);
/** A campaign with its decisions: a direction, the Designer's pictures and the page's sections. */
const decided = () =>
  item("campaign", "chat", {
    goal: "Spring sale",
    direction: "Fresh and light.",
    style: "fresh",
    tasks: [
      { role: "designer", what: "Two pictures", brief: { pictures: [{ shows: "The tote in spring light", products: [{ name: "Classic tote", photos: ["f1"] }], format: "square" }] } },
      { role: "web", what: "A page for the sale", brief: { page: { purpose: "Sell the spring sets", sections: ["A hero with the offer"] } } },
      { role: "social", what: "Three posts", waitsFor: 1 },
    ],
  });
const work = (items: ChatProposalItem[], extra: Partial<ChatProposal> = {}): ChatProposal => ({ id: "p1", items, status: "open", standing: "current", replacedById: null, notes: [], dropped: [], canConfirm: true, ...extra });
const card = (proposal: ChatProposal) => renderWithRouter(<ProposalCard workspaceId="w1" conversationId="c1" proposal={proposal} />, "/w/w1/chat");
/** The work's items, in any language: the rows of the card's own list. */
const rows = () => Array.from(screen.getByRole("region").querySelector("ol")!.children) as HTMLElement[];

/** ai-and-chat.md, Proposals */
describe("ProposalCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the work as one card, an item for each role with what it will do, and confirms it once", async () => {
    const requests = mockApi({ [`POST ${base}/confirm`]: () => ok(work([campaign({ state: "started", target: "campaign", targetId: "k1" }), shots({ state: "started", target: "product_work", targetId: "t1" }), video({ state: "started", target: "video_work", targetId: "t2" })], { status: "confirmed" })) });
    await card(work([campaign(), shots(), video()]));
    const section = screen.getByRole("region", { name: "Work for your team" });
    expect(rows().map((row) => row.querySelector("p")?.textContent)).toEqual(["Team chat · A campaign for your team", "Designer · Product shots from your photos", "Videographer · A short video"]);
    // A campaign names each task and who makes it; the other items say what the person asked for.
    expect(within(section).getByText("Spring sale")).toBeInTheDocument();
    expect(within(rows()[0]!).getAllByRole("listitem").map((task) => task.textContent)).toEqual(["1.Web designer: A page for the sale", "2.Social manager: Three posts (after task 1)"]);
    expect(within(rows()[1]!).getByText("On a marble shelf")).toBeInTheDocument();
    expect(within(section).getAllByRole("button", { name: "Confirm" })).toHaveLength(1);
    fireEvent.click(within(section).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(requests.filter((request) => request.method === "POST" && request.url.endsWith("/confirm"))).toHaveLength(1));
  });

  it("once confirmed, what the workspace shows elsewhere is read again, so the work that started is told and counted at once; the chat is not", async () => {
    const tasks = queryOptions({ queryKey: ["workspaces", "w1", "team", "tasks"], queryFn: () => 1, staleTime: Infinity });
    const chat = queryOptions({ queryKey: ["workspaces", "w1", "chat", "list"], queryFn: () => 1, staleTime: Infinity });
    mockApi({ [`POST ${base}/confirm`]: () => ok(work([campaign({ state: "started", target: "campaign", targetId: "k1" })], { status: "confirmed" })) });
    await card(work([campaign()]));
    await queryClient.fetchQuery(tasks);
    await queryClient.fetchQuery(chat);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(queryClient.getQueryState(tasks.queryKey)?.isInvalidated).toBe(true));
    expect(queryClient.getQueryState(chat.queryKey)?.isInvalidated).toBe(false);
  });

  it("says the work is being handed over while confirming", async () => {
    mockApi({ [`POST ${base}/confirm`]: () => new Promise<Response>(() => undefined) });
    await card(work([campaign(), video()]));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Handing the work to your team…");
    expect(screen.getByRole("region", { name: "Work for your team" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Not now" })).toBeDisabled();
    // Nothing is changed while it is handed over, and no button moves.
    for (const pencil of screen.getAllByRole("button", { name: /^Change:/ })) expect(pencil).toBeDisabled();
  });

  it("says what confirming will not do by itself, while there is still something to decide", async () => {
    mockApi({});
    await card(work([campaign()], { notes: ["no_social_account", "pictures_without_product"] }));
    expect(screen.getByText(/No social account is connected yet/)).toBeInTheDocument();
    expect(screen.getByText(/You sent no photo of the product/)).toBeInTheDocument();
  });

  it("says beside Confirm what confirming does and costs, with the credits left; not once there is nothing to confirm", async () => {
    mockApi({});
    const open = await renderWithRouter(<ProposalCard workspaceId="w1" conversationId="c1" proposal={work([campaign()])} account={meAccount()} />, "/w/w1/chat");
    expect(screen.getByText(/^Confirming starts the work and uses credits\. You see what each draft used, and nothing is posted or published until you approve it\./)).toHaveTextContent("820 credits left.");
    open.unmount();
    await card(work([campaign({ state: "started", target: "campaign", targetId: "k1" })], { status: "confirmed" }));
    expect(screen.queryByText(/Confirming starts the work/)).not.toBeInTheDocument();
  });

  it("keeps the note that its posts have no channel after confirming, with the way to Channels", async () => {
    mockApi({});
    await card(work([campaign({ state: "started", target: "campaign", targetId: "k1" })], { status: "confirmed", notes: ["no_social_account"] }));
    expect(screen.getByText("With your team")).toBeInTheDocument();
    expect(screen.getByText(/No social account is connected yet, so these posts are planned on your calendar but will not go out/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Channels" })).toHaveAttribute("href", "/w/w1/channels");
  });

  it("once confirmed, says it is with the team and each item leads to its work", async () => {
    await card(
      work(
        [
          campaign({ state: "started", target: "campaign", targetId: "k1" }),
          shots({ state: "started", target: "product_work", targetId: "t1" }),
          video({ state: "started", target: "video_work", targetId: "t2" }),
          item("product_drafts", "store", { items: [{ words: "A tote", fileIds: [] }] }, { state: "started", target: "product_drafts", targetId: null }),
          item("site_fill", "web", { note: "Warm", pictures: true }, { state: "started", target: "site_fill", targetId: "s1" }),
          item("page", "web", { title: "Gifts", note: "Our gift sets" }, { state: "started", target: "page", targetId: "g1" }),
        ],
        { status: "confirmed" },
      ),
    );
    expect(screen.getByText("With your team")).toBeInTheDocument();
    expect(screen.getAllByText("Started")).toHaveLength(6);
    expect(screen.getByRole("link", { name: /Open the campaign's plan/ })).toHaveAttribute("href", "/w/w1/campaigns/k1/plan");
    expect(screen.getByRole("link", { name: /See it in Tasks/ })).toHaveAttribute("href", "/w/w1/team/tasks");
    expect(screen.getByRole("link", { name: /Open the video studio/ })).toHaveAttribute("href", "/w/w1/team/video");
    expect(screen.getByRole("link", { name: /See the drafts/ })).toHaveAttribute("href", "/w/w1/products");
    expect(screen.getByRole("link", { name: /Open the site editor/ })).toHaveAttribute("href", "/w/w1/website/editor");
    expect(screen.getByRole("link", { name: /Open the page/ })).toHaveAttribute("href", "/w/w1/website/pages/g1");
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Not now" })).not.toBeInTheDocument();
  });

  it("partly refused: what started leads to its work, the refused item says why, and the rest is tried again or left", async () => {
    const partly = work([campaign({ state: "started", target: "campaign", targetId: "k1" }), video({ state: "refused", errorCode: "ai_video_closed" })], { status: "partial" });
    const requests = mockApi({
      [`POST ${base}/confirm`]: () => ok(work([partly.items[0]!, video({ state: "started", target: "video_work", targetId: "t2" })], { status: "confirmed" })),
      [`POST ${base}/dismiss`]: () => ok({ ...partly, status: "confirmed" }),
    });
    await card(partly);
    expect(screen.getByText("Partly started")).toBeInTheDocument();
    expect(screen.getByText(/Part of the work started/)).toBeInTheDocument();
    expect(within(rows()[0]!).getByRole("link", { name: /Open the campaign's plan/ })).toBeInTheDocument();
    expect(within(rows()[1]!).getByRole("alert")).toHaveTextContent("Could not start. Your team can't make videos yet.");
    // What started is not changed; what was refused still can be.
    expect(screen.queryByRole("button", { name: /^Change: Team chat/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change: Videographer, A short video" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leave the rest" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try the rest again" }));
    await waitFor(() => expect(requests.some((request) => request.url.endsWith("/confirm"))).toBe(true));
  });

  it("started work that says what it started is its own card, with what was asked for folded above it; several products are a row each", async () => {
    const reads = { "GET /v1/workspaces/w1/team/tasks": () => ok({ items: [], needsYou: 0 }), "GET /v1/workspaces/w1/team/tasks/t1": () => apiError(404, "not_found"), "GET /v1/workspaces/w1/catalog": () => apiError(403, "forbidden"), "GET /v1/workspaces/w1/catalog/drafts": () => apiError(403, "forbidden"), "GET /v1/workspaces/w1/catalog/drafts/d1": () => apiError(403, "forbidden") };
    mockApi(reads);
    await card(
      work(
        [
          shots({ state: "started", target: "product_work", targetId: "t1", targetIds: ["t1"] }),
          item("product_drafts", "store", { items: [{ words: "A tote", fileIds: [] }, { words: "A mug", fileIds: [] }] }, { state: "started", target: "product_drafts", targetId: "d1", targetIds: ["d1", "d2"] }),
        ],
        { status: "confirmed" },
      ),
    );
    // A row of several opens as a region of its own, so the work's list is named here.
    const items = () => Array.from(screen.getByRole("list", { name: "The work, by who does it" }).children) as HTMLElement[];
    expect(await within(items()[0]!).findByText(/^This is no longer here/)).toBeInTheDocument();
    expect(within(items()[0]!).getByText("On a marble shelf").closest("details")).not.toHaveAttribute("open");
    expect(screen.queryByRole("link", { name: "See it in Tasks" })).not.toBeInTheDocument();
    // The first is open; what the person may not read is said, never shown empty.
    expect(within(items()[1]!).getByRole("button", { name: /A tote$/, expanded: true })).toBeInTheDocument();
    expect(within(items()[1]!).getByRole("button", { name: /A mug$/, expanded: false })).toBeInTheDocument();
    expect(await within(items()[1]!).findByText(/^This draft did not load\./)).toBeInTheDocument();
  });

  it("failed: no item started, each says why, and it is offered again; when the request itself fails it says so and can be tried again; dismisses it", async () => {
    const requests = mockApi({ [`POST ${base}/confirm`]: () => apiError(403, "workspace_locked"), [`POST ${base}/dismiss`]: () => ok(work([campaign()], { status: "dismissed" })), "GET /v1/workspaces/w1/chat/conversations/c1": () => apiError(404, "not_found") });
    await card(work([campaign({ state: "refused", errorCode: "credits_exhausted" })], { status: "failed" }));
    expect(within(rows()[0]!).getByRole("alert")).toHaveTextContent(/Could not start\..*AI credits/);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(requests.some((request) => request.url.endsWith("/confirm"))).toBe(true));
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    await waitFor(() => expect(requests.some((request) => request.url.endsWith("/dismiss"))).toBe(true));
  });

  it("says what of the work could not be prepared, and still confirms the rest", async () => {
    mockApi({});
    await card(work([campaign()], { dropped: ["part", "put_on"] }));
    const said = screen.getByRole("note");
    expect(said).toHaveTextContent("A part of this work could not be prepared");
    expect(said).toHaveTextContent("did not say which product or discount");
    expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled();
  });

  it("nothing of the work could be prepared: a plain notice, with nothing to confirm", async () => {
    mockApi({});
    await card(work([], { status: "dismissed", dropped: ["part"], canConfirm: false }));
    expect(screen.getByRole("note")).toHaveTextContent("could not be prepared, so nothing started. Ask for it again.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("Not now")).not.toBeInTheDocument();
  });

  it("tells a member that the owner or an admin confirms work that holds the site's, and offers only Not now", async () => {
    await card(work([campaign(), item("site_fill", "web", { note: "Warm and simple", pictures: true })], { canConfirm: false }));
    expect(rows()[1]).toHaveTextContent("Web designer · A draft of your store's site");
    expect(rows()[1]).toHaveTextContent("Warm and simple");
    expect(screen.getByText("The account's owner or an admin confirms this.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Change:/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not now" })).toBeInTheDocument();
  });

  it("shows work of a kind or a role it does not know as other work of the team, and still confirms it", async () => {
    await card(work([item("newsletter", "writer", { note: "x" })]));
    expect(rows()[0]!.querySelector("p")?.textContent).toBe("Your team · Other work");
    expect(screen.getByRole("button", { name: "Confirm" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Change:/ })).not.toBeInTheDocument();
  });

  /** ai-and-chat.md, When a card is outdated */
  describe("when something was said after it", () => {
    it("while that is answered, Confirm and changing wait in their places, and it can still be put aside", async () => {
      mockApi({ [`POST ${base}/dismiss`]: () => ok(work([campaign()], { status: "dismissed" })) });
      await renderWithRouter(<ProposalCard workspaceId="w1" conversationId="c1" proposal={work([campaign()])} held />, "/w/w1/chat");
      expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Change: Team chat, A campaign for your team" })).toBeDisabled();
      expect(screen.getByText("Waiting for the reply to the last message, as it may change this.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Not now" })).toBeEnabled();
      expect(screen.queryByText("Outdated")).not.toBeInTheDocument();
    });

    it("the API says it too, for a page that is not the one answering", async () => {
      mockApi({});
      await card(work([campaign()], { standing: "held" }));
      expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled();
    });

    it("answered with no newer card: it can still be confirmed, and says it is from before the last messages", async () => {
      mockApi({});
      await card(work([campaign()], { standing: "earlier" }));
      expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled();
      expect(screen.getByText("This is from before the last message. Confirm it only if it is still what you want.")).toBeInTheDocument();
    });

    it("a newer card took its place: it says it is outdated, folds, has nothing to confirm, and leads to the newer one", async () => {
      mockApi({});
      const show = vi.fn();
      await renderWithRouter(
        <ReviewPlaceProvider value={{ hold: () => null, show }}>
          <ProposalCard workspaceId="w1" conversationId="c1" proposal={work([campaign(), video()], { status: "dismissed", standing: "replaced", replacedById: "p2" })} account={meAccount()} />
        </ReviewPlaceProvider>,
        "/w/w1/chat",
      );
      const section = screen.getByRole("region", { name: "Work for your team" });
      expect(within(section).getAllByText("Outdated").length).toBeGreaterThan(0);
      for (const name of ["Confirm", "Not now", /^Change:/, "Try the rest again"]) expect(within(section).queryByRole("button", { name })).not.toBeInTheDocument();
      expect(within(section).queryByText(/Confirming starts the work/)).not.toBeInTheDocument();
      expect(within(section).queryByText("Not now")).not.toBeInTheDocument();
      // What it was stays one click away.
      expect(within(section).getByText("Spring sale").closest("details")).not.toHaveAttribute("open");
      fireEvent.click(within(section).getByRole("button", { name: "See the newer one" }));
      expect(show).toHaveBeenCalledWith("p2");
    });

    it("partly started when it was replaced: what started stays, the rest is outdated and not tried again", async () => {
      mockApi({});
      await card(work([campaign({ state: "started", target: "campaign", targetId: "k1" }), video({ state: "refused", errorCode: "ai_video_closed" })], { status: "confirmed", standing: "replaced", replacedById: "p2" }));
      expect(within(rows()[0]!).getByText("Started")).toBeInTheDocument();
      expect(within(rows()[1]!).getByText("Outdated")).toBeInTheDocument();
      expect(within(rows()[1]!).queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Try the rest again" })).not.toBeInTheDocument();
      // Nowhere to lead to here: no dead button.
      expect(screen.queryByRole("button", { name: "See the newer one" })).not.toBeInTheDocument();
    });

    it("confirmed a moment too late: the refusal is not an error, the card is read again and says how it stands", async () => {
      const requests = mockApi({ [`POST ${base}/confirm`]: () => apiError(409, "proposal_outdated") });
      await card(work([campaign()]));
      fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
      await waitFor(() => expect(requests.some((request) => request.url.endsWith("/confirm"))).toBe(true));
      await waitFor(() => expect(screen.getByRole("region", { name: "Work for your team" })).toHaveAttribute("aria-busy", "false"));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("in Arabic", async () => {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
      mockApi({});
      await renderWithRouter(
        <ReviewPlaceProvider value={{ hold: () => null, show: vi.fn() }}>
          <ProposalCard workspaceId="w1" conversationId="c1" proposal={work([campaign()], { status: "dismissed", standing: "replaced", replacedById: "p2" })} />
        </ReviewPlaceProvider>,
        "/w/w1/chat",
      );
      expect(screen.getAllByText("قديم").length).toBeGreaterThan(0);
      expect(screen.getByRole("button", { name: "شوف الأحدث" })).toBeInTheDocument();
    });
  });

  it("work a later card changed is shown there: here is that it is outdated, and the way to it", async () => {
    mockApi({});
    const show = vi.fn();
    await renderWithRouter(
      <ReviewPlaceProvider value={{ hold: () => null, show }}>
        <ProposalCard workspaceId="w1" conversationId="c1" proposal={work([shots({ state: "started", target: "product_work", targetId: "t1", targetIds: ["t1"] })], { status: "confirmed" })} newest={new Map([["t1", "p2"]])} />
      </ReviewPlaceProvider>,
      "/w/w1/chat",
    );
    expect(within(rows()[0]!).getByText("Outdated")).toBeInTheDocument();
    fireEvent.click(within(rows()[0]!).getByRole("button", { name: "See the newer one" }));
    expect(show).toHaveBeenCalledWith("p2");
  });

  it("refused for want of credits: offers the ways to more beside the reason", async () => {
    mockApi({ "GET /v1/accounts/a1/add-ons": () => ok(meAddOns()), "GET /v1/accounts/a1/lines": () => ok(meLines()) });
    await renderWithRouter(<ProposalCard workspaceId="w1" conversationId="c1" proposal={work([campaign({ state: "refused", errorCode: "credits_exhausted" })], { status: "failed" })} account={meAccount()} />, "/w/w1/chat");
    expect(within(rows()[0]!).getByRole("alert")).toHaveTextContent("There aren't enough AI credits left for this. More can be added under Billing.");
    expect(await within(rows()[0]!).findByRole("link", { name: "Top up once" })).toBeInTheDocument();
  });

  it("speaks Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await card(work([item("page", "web", { title: "هدايا", note: "صفحة للهدايا" }), video({ state: "refused", errorCode: "ai_video_closed" })], { status: "partial" }));
    expect(screen.getByRole("region", { name: "شغل لفريقك" })).toBeInTheDocument();
    expect(screen.getByText("مصمم الموقع")).toBeInTheDocument();
    expect(screen.getByText("صفحة جديدة لمتجرك")).toBeInTheDocument();
    expect(screen.getByText("فيديو قصير")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "جرّب الباقي تاني" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "سيب الباقي" })).toBeInTheDocument();
  });

  it("an item is changed before confirming: a campaign's task's words, or a task taken out", async () => {
    let sent: unknown;
    mockApi({
      [`PUT ${base}/items/0`]: async (request) => {
        sent = await request.json();
        return ok(work([campaign({ payload: (sent as { payload: Record<string, unknown> }).payload }), shots()]));
      },
    });
    await card(work([campaign(), shots()]));
    fireEvent.click(screen.getByRole("button", { name: "Change: Team chat, A campaign for your team" }));
    const dialog = await screen.findByRole("dialog", { name: "Change before confirming" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "1. Web designer" }), { target: { value: "A page for the gift sets" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove task 2" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toEqual({ payload: { goal: "Spring sale", tasks: [{ role: "web", what: "A page for the gift sets", waitsFor: null }] } }));
  });

  it("a video's note is changed by its own item", async () => {
    let sent: unknown;
    mockApi({
      [`PUT ${base}/items/1`]: async (request) => {
        sent = await request.json();
        return ok(work([campaign(), video()]));
      },
    });
    await card(work([campaign(), video()]));
    fireEvent.click(screen.getByRole("button", { name: "Change: Videographer, A short video" }));
    const dialog = await screen.findByRole("dialog", { name: "Change before confirming" });
    expect(within(dialog).getByRole("textbox", { name: "For the whole video (optional)" })).toHaveValue("Slow and calm");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "For the whole video (optional)" }), { target: { value: "End on the cup" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toEqual({ payload: { shape: "tall", loop: false, note: "End on the cup", scenes: [scene("f1"), scene("f2", "The ribbon stirs")], sound: { music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: true, end: { on: false, items: [], text: "", productId: null, discountId: null, language: null } } } }));
  });

  it("a video shows its storyboard: its shape, how many scenes, its note, and each scene in order with its picture", async () => {
    await card(work([video()]));
    const row = rows()[0]!;
    expect(row.querySelector("p")?.textContent).toBe("Videographer · A short video");
    expect(within(row).getByText("Tall · Scenes: 2")).toBeInTheDocument();
    expect(within(row).getByText("Slow and calm")).toBeInTheDocument();
    expect(within(within(row).getByRole("list", { name: "Scenes" })).getAllByRole("listitem").map((each) => each.textContent)).toEqual(["1.A picture brought to life", "2.A picture brought to life: The ribbon stirs"]);
    expect(within(row).getByTitle("Picture 1")).toHaveAttribute("href", expect.stringContaining("/files/f1/"));
    expect(within(row).getByTitle("Picture 2")).toHaveAttribute("href", expect.stringContaining("/files/f2/"));
    // A choice the Team chat left out is shown as what it will be: tall, not a loop, with no scene.
    const bare = await card(work([item("video_work", "video", {})]));
    expect(within(bare.container).getByText("Tall · Scenes: 0")).toBeInTheDocument();
    expect(within(bare.container).queryByText(/Loops/)).not.toBeInTheDocument();
  });

  it("a product shows the very pictures it gets, and the person takes one off or adds another before confirming", async () => {
    const product = item("product_drafts", "store", { items: [{ words: "A tote, 450 EGP", fileIds: ["shot", "photo"], productId: null }] });
    const other = { id: "other", kind: "photo", name: "other.jpg", mimeType: "image/jpeg", sizeBytes: 1000, width: 800, height: 600, durationMs: null, hasThumbnail: true, uploadedByName: "Test Owner", createdAt: "2026-01-10T09:00:00.000Z", expiresAt: null, logoSlot: null, photoLabel: null, productId: null };
    const sent: unknown[] = [];
    mockApi({
      "GET /v1/workspaces/w1/files": () => ok({ items: [other], total: 1, page: 1, pageSize: 50, workspaceBytes: 0, canManage: true }),
      [`PUT ${base}/items/0`]: async (request) => {
        sent.push(await request.json());
        return ok(work([product]));
      },
    });
    await card(work([product]));
    const shown = within(rows()[0]!).getByRole("group", { name: "Its pictures, the cover first" });
    expect(within(shown).getAllByRole("link").map((link) => /files\/(\w+)/.exec(link.getAttribute("href")!)![1])).toEqual(["shot", "photo"]);

    fireEvent.click(screen.getByRole("button", { name: /^Change: Store manager/ }));
    const dialog = await screen.findByRole("dialog", { name: "Change before confirming" });
    const pictures = within(dialog).getByRole("group", { name: "Its pictures, the cover first" });
    fireEvent.click(within(pictures).getByRole("button", { name: /Picture 2/ }));
    fireEvent.click(within(pictures).getByRole("button", { name: "Add pictures" }));
    const library = (await screen.findAllByRole("dialog")).at(-1)!;
    fireEvent.click(await within(library).findByRole("checkbox", { name: "other.jpg" }));
    fireEvent.click(within(library).getByRole("button", { name: /^Add 1 picture/ }));
    await waitFor(() => expect(within(pictures).getAllByRole("link")).toHaveLength(2));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toEqual([{ payload: { items: [{ words: "A tote, 450 EGP", fileIds: ["shot", "other"], productId: null }] } }]));
  });

  it("a storyboard with a product scene shows the product's photos, its setting and its scene example; it is edited whole before confirming, with no picture added there", async () => {
    const board = { shape: "wide", loop: true, note: "", scenes: [scene("f2", "Steam rises"), { kind: "product", photos: ["f1"], line: "On a marble counter", example: "f9" }] };
    const storyboard = item("video_work", "video", board);
    const sent: unknown[] = [];
    mockApi({
      [`PUT ${base}/items/0`]: async (request) => {
        sent.push(await request.json());
        return ok(work([storyboard]));
      },
    });
    await card(work([storyboard]));
    const row = rows()[0]!;
    expect(within(row).getByText("Wide · Scenes: 2 · Loops")).toBeInTheDocument();
    expect(Array.from(within(row).getByRole("list", { name: "Scenes" }).children).map((each) => each.textContent)).toEqual(["1.A picture brought to life: Steam rises", "2.The product in a scene: On a marble counterScene example:"]);
    expect(within(row).getByTitle("Product photo 1")).toHaveAttribute("href", expect.stringContaining("/files/f1/"));
    expect(within(row).getByTitle("Scene example")).toHaveAttribute("href", expect.stringContaining("/files/f9/"));

    fireEvent.click(screen.getByRole("button", { name: "Change: Videographer, A short video" }));
    const dialog = await screen.findByRole("dialog", { name: "Change before confirming" });
    // The pictures are the ones sent in the chat: none is added here.
    expect(within(dialog).getByText("The pictures are the ones you sent in this chat. To use others, send them here and ask again.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Add pictures" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: /^Wide/ })).toBeChecked();
    expect(within(dialog).getByRole("switch", { name: "A loop" })).toBeChecked();

    // The product scene first, in another setting, following no example; square, and not a loop.
    fireEvent.click(within(dialog).getByRole("button", { name: "Move scene 2 earlier" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Edit scene 1" }));
    const open = within(dialog).getByRole("group", { name: "The product in a scene (1)" });
    expect(within(open).queryByRole("button", { name: "Add photos" })).not.toBeInTheDocument();
    fireEvent.click(within(open).getByRole("button", { name: "Remove the scene example" }));
    expect(within(open).queryByRole("button", { name: "Add an example" })).not.toBeInTheDocument();
    fireEvent.change(within(open).getByRole("textbox", { name: "The setting (optional)" }), { target: { value: "On dark stone" } });
    fireEvent.click(within(dialog).getByRole("radio", { name: /^Square/ }));
    fireEvent.click(within(dialog).getByRole("switch", { name: "A loop" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toEqual([{ payload: { shape: "square", loop: false, note: "", scenes: [{ kind: "product", photos: ["f1"], line: "On dark stone", example: null }, scene("f2", "Steam rises")], sound: { music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: true, end: { on: false, items: [], text: "", productId: null, discountId: null, language: null } } } }]));
  });

  it("a storyboard emptied of its scenes is not sent: the dialog says a video needs one", async () => {
    const requests = mockApi({});
    await card(work([video()]));
    fireEvent.click(screen.getByRole("button", { name: "Change: Videographer, A short video" }));
    const dialog = await screen.findByRole("dialog", { name: "Change before confirming" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove scene 2" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove scene 1" }));
    // Only pictures were sent: with none left, there is nothing a scene could start from.
    expect(within(dialog).queryByRole("button", { name: "Add a product scene" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Add at least one scene. A video always starts from a picture or a photo of the product.")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "PUT")).toBe(false);
  });

  it("a campaign says its direction and, under each task, what was decided for it", async () => {
    await card(work([decided()]));
    const row = rows()[0]!;
    expect(within(row).getByText("Direction:").parentElement).toHaveTextContent("Direction: Fresh and light.");
    const [designer, web, social] = Array.from(row.querySelector("ol")!.children) as HTMLElement[];
    expect(designer!.querySelector("p")).toHaveTextContent("Designer: Two pictures");
    expect(Array.from(within(designer!).getByRole("list", { name: "Pictures" }).children).map((each) => each.textContent)).toEqual(["1.The tote in spring lightProduct: Classic tote · Square"]);
    expect(within(designer!).getByTitle("Product photo 1")).toHaveAttribute("href", expect.stringContaining("/files/f1/"));
    expect(within(web!).getByText("What it is for:").parentElement).toHaveTextContent("What it is for: Sell the spring sets");
    expect(within(within(web!).getByRole("list", { name: "Sections" })).getAllByRole("listitem").map((each) => each.textContent)).toEqual(["1.A hero with the offer"]);
    // A task with nothing decided is its text alone.
    expect(social!.textContent).toBe("3.Social manager: Three posts (after task 1)");
    // A campaign with no direction says none.
    const bare = await card(work([campaign()]));
    expect(within(bare.container).queryByText("Direction:")).not.toBeInTheDocument();
  });

  it("a campaign's direction and what was decided for a task are changed before confirming, and sent cleaned", async () => {
    let sent: unknown;
    mockApi({
      [`PUT ${base}/items/0`]: async (request) => {
        sent = await request.json();
        return ok(work([decided()]));
      },
    });
    await card(work([decided()]));
    fireEvent.click(screen.getByRole("button", { name: "Change: Team chat, A campaign for your team" }));
    const dialog = await screen.findByRole("dialog", { name: "Change before confirming" });
    expect(within(dialog).getByRole("combobox", { name: "Look" })).toHaveTextContent("Fresh and icy");
    const direction = within(dialog).getByRole("textbox", { name: "The campaign's direction" });
    expect(direction).toHaveValue("Fresh and light.");
    expect(direction).toHaveAttribute("maxlength", "600");
    fireEvent.change(direction, { target: { value: "Bright and bold." } });

    // What was decided is a locked summary under its task; for the Social manager, how many posts.
    expect(within(dialog).getByText("The tote in spring light")).toBeInTheDocument();
    expect(within(dialog).getByText("Sell the spring sets")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Change what was decided for task 3" })).toBeInTheDocument();

    // The Designer's one picture is taken out: nothing is decided for that task any more.
    const first = within(dialog).getByRole("button", { name: "Change what was decided for task 1" });
    fireEvent.click(first);
    expect(first).toHaveAttribute("aria-expanded", "true");
    // The photos are the ones sent in the chat: none is added here.
    fireEvent.click(within(dialog).getByRole("button", { name: "Edit picture 1" }));
    expect(within(within(dialog).getByRole("group", { name: "Picture 1" })).queryByRole("button", { name: "Add photos" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove picture 1" }));

    // One task's brief is open at a time. The page: another purpose, a section added, and one left empty.
    const second = within(dialog).getByRole("button", { name: "Change what was decided for task 2" });
    fireEvent.click(second);
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(within(dialog).getAllByText("Nothing decided yet. Your team works from the task's text.")).toHaveLength(2);
    fireEvent.change(within(dialog).getByRole("textbox", { name: "What the page is for" }), { target: { value: "Sell the spring sets this week" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add a section" }));
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Section 2" }), { target: { value: "The three sets" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add a section" }));
    expect(within(dialog).getByRole("textbox", { name: "Section 3" })).toHaveValue("");
    fireEvent.click(second);
    // Closed again: the summary says what is decided now.
    expect(within(dialog).getByText("Sell the spring sets this week")).toBeInTheDocument();
    expect(within(dialog).getByText("The three sets")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent).toEqual({
        payload: {
          goal: "Spring sale",
          direction: "Bright and bold.",
          style: "fresh",
          tasks: [
            { role: "designer", what: "Two pictures" },
            { role: "web", what: "A page for the sale", brief: { page: { purpose: "Sell the spring sets this week", sections: ["A hero with the offer", "The three sets"] } } },
            { role: "social", what: "Three posts", waitsFor: 1 },
          ],
        },
      }),
    );
  });

  it("is laid out in the dashboard's language inside a reply in the other; only the team's own words follow theirs", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const inReply = async () => (await renderWithRouter(<div dir="ltr"><ProposalCard workspaceId="w1" conversationId="c1" proposal={work([decided()])} /></div>, "/w/w1/chat")).unmount;
    const unmount = await inReply();
    const arabic = screen.getByRole("region", { name: "شغل لفريقك" });
    expect(arabic).toHaveAttribute("dir", "rtl");
    expect(within(arabic).getByText("Fresh and light.")).toHaveAttribute("dir", "auto");
    unmount();
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    await inReply();
    expect(screen.getByRole("region", { name: "Work for your team" })).toHaveAttribute("dir", "ltr");
  });

  it("says in Arabic that nothing could be prepared", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({});
    await card(work([], { status: "dismissed", dropped: ["part"], canConfirm: false }));
    expect(screen.getByRole("note")).toHaveTextContent("مفيش حاجة بدأت. اطلبه تاني.");
  });

  it("shows a campaign's decisions in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await card(work([decided(), video()]));
    expect(within(rows()[0]!).getByText("الاتجاه:").parentElement).toHaveTextContent("الاتجاه: Fresh and light.");
    expect(within(rows()[0]!).getByText("المنتج: Classic tote · مربعة")).toBeInTheDocument();
    expect(within(rows()[0]!).getByText("الغرض منها:")).toBeInTheDocument();
    expect(within(rows()[1]!).getByText("طويل · المشاهد: 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "غيّر: شات الفريق، حملة لفريقك" }));
    const dialog = await screen.findByRole("dialog", { name: "غيّر قبل ما تأكّد" });
    expect(within(dialog).getByRole("textbox", { name: "اتجاه الحملة" })).toHaveValue("Fresh and light.");
    expect(within(dialog).getByRole("button", { name: "غيّر اللي اتقرر للمهمة 1" })).toBeInTheDocument();
  });
});
