import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ReviewHold, ReviewPlaceProvider } from "@/lib/review/review-place";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { TaskReviewCard } from "./task-review-card";

const TASKS = "/v1/workspaces/w1/team/tasks";
const draft = { id: "d1", version: 1, text: "Gift sets that say thank you.", fileId: null, pictures: [], posts: [], pageId: null, sound: null, createdAt: "2026-01-12T09:00:00.000Z", feedback: null, preview: false, leftOff: [] };
const task = (extra: object = {}) => ({ taskId: "t1", role: "social", campaignId: "k1", campaignTitle: "Winter launch", chatId: "c1", replacedById: null, approvedAutomatically: false, make: null, sourceFileIds: [], cleanFileIds: [], brief: null, direction: null, videoFrom: null, scenes: null, sceneFileId: null, faceFileIds: [], full: false, soundChangeable: false, what: "Three posts", status: "in_review", error: null, changeNote: null, changePicture: null, draft, updatedAt: "2026-01-12T09:00:00.000Z", ...extra });
const approval = (extra: object = {}) => ({ effect: "campaign_continues", mayApprove: true, starts: [], remaining: 2, posts: [], publishing: true, ...extra });
/** The card, with the task as the API has it now and what approving it would do. `holds`: what the chat around it says of the work, by its id. */
async function card(first: object, more: Parameters<typeof mockApi>[0] = {}, does: object = approval(), holds: Record<string, ReviewHold> = {}) {
  const show = vi.fn();
  let now: object | null = first;
  const requests = mockApi({
    "GET /v1/me": () => apiError(401, "unauthenticated"),
    [`GET ${TASKS}`]: () => ok({ items: now ? [now] : [], needsYou: 0 }),
    [`GET ${TASKS}/t1`]: () => (now ? ok(now) : apiError(404, "not_found")),
    [`GET ${TASKS}/t1/approval`]: () => ok(does),
    ...more,
  });
  await renderWithRouter(
    <ReviewPlaceProvider value={{ hold: (id) => holds[id] ?? null, show }}>
      <TaskReviewCard workspaceId="w1" taskId="t1" />
    </ReviewPlaceProvider>,
    "/w/w1",
  );
  return { requests, show, move: (next: object | null) => (now = next), sent: (path: string) => requests.filter((each) => each.method === "POST" && new URL(each.url).pathname === `${TASKS}/t1/${path}`) };
}

/** ai-and-chat.md, Reviewing in the chat; plan-and-tasks.md, What approving does */
describe("TaskReviewCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the draft, says what approving does, and approves it once; the card then says it is approved", async () => {
    let move: (next: object) => void = () => undefined;
    const shown = await card(task(), {
      [`POST ${TASKS}/t1/approve`]: () => {
        move(task({ status: "approved" }));
        return ok(task({ status: "approved" }));
      },
    });
    move = shown.move;
    const article = await screen.findByRole("article", { name: "Three posts" });
    expect(await within(article).findByText("Approving keeps this for the campaign. 2 other tasks are still to approve before its posts go on your calendar.")).toBeInTheDocument();
    expect(within(article).getByText("Gift sets that say thank you.")).toBeInTheDocument();
    expect(within(article).getByRole("link", { name: "Open: Three posts" })).toHaveAttribute("href", "/w/w1/campaigns/k1/plan");
    fireEvent.click(within(article).getByRole("button", { name: /^Approve/ }));
    expect(await within(article).findByText("Approved")).toBeInTheDocument();
    expect(within(article).queryByRole("button", { name: /^Approve/ })).not.toBeInTheDocument();
    expect(shown.sent("approve")).toHaveLength(1);
  });

  it("the campaign's last draft names where and when each post goes out, and what would stop one", async () => {
    await card(task(), {}, approval({ effect: "campaign_created", remaining: 0, posts: [{ channel: "instagram", at: "2026-01-18T16:00:00.000Z", atOnce: false, reason: null }, { channel: "facebook", at: "2026-01-19T10:00:00.000Z", atOnce: false, reason: "no_account" }] }));
    const list = await screen.findByText(/^This is the campaign's last task\. Approving puts its 2 posts on your calendar, and they go out by themselves:$/);
    const posts = within(list.parentElement!).getAllByRole("listitem");
    expect(posts[0]).toHaveTextContent(/^Instagram, Sunday/);
    expect(posts[1]).toHaveTextContent(/^Facebook, Monday.*As things are now, it won't go out\./);
  });

  it("a post asked for at once goes out as soon as it is approved; one whose time has passed says so, and what to do", async () => {
    await card(task(), {}, approval({ effect: "campaign_created", remaining: 0, posts: [{ channel: "instagram", at: "2026-01-18T16:00:00.000Z", atOnce: true, reason: null }, { channel: "facebook", at: "2026-01-11T10:00:00.000Z", atOnce: false, reason: "missed" }] }));
    const posts = within((await screen.findByText(/^This is the campaign's last task\./)).parentElement!).getAllByRole("listitem");
    expect(posts[0]).toHaveTextContent("Instagram, as soon as you approve");
    expect(posts[1]).toHaveTextContent("Its time has already passed, so it won't go out. Ask for changes to give it another time.");
    expect(posts[1]).not.toHaveTextContent("As things are now");
  });

  /** ai-and-chat.md, When a card is outdated */
  describe("once something was said after it", () => {
    it("a newer card would take its place: it says it is outdated, offers no Approve, and leads to that card", async () => {
      const { show } = await card(task(), {}, approval(), { t1: { why: "changing", by: "p2" } });
      const article = await screen.findByRole("article", { name: "Three posts" });
      expect(within(article).getByText("Outdated")).toBeInTheDocument();
      expect(within(article).queryByText("Needs review")).not.toBeInTheDocument();
      // The draft itself can still be read.
      expect(within(article).getByText("Gift sets that say thank you.")).toBeInTheDocument();
      for (const name of [/^Approve/, /^Ask for changes/, /^Discard/]) expect(within(article).queryByRole("button", { name })).not.toBeInTheDocument();
      expect(within(article).getByText(/A newer version of this waits for you to confirm it\./)).toBeInTheDocument();
      fireEvent.click(within(article).getByRole("button", { name: "See the newer one" }));
      expect(show).toHaveBeenCalledWith("p2");
    });

    it("while the last message is answered, Approve waits in its place and says why; the rest can be used", async () => {
      await card(task(), {}, approval(), { k1: { why: "answering" } });
      const approve = await screen.findByRole("button", { name: /^Approve/ });
      expect(approve).toBeDisabled();
      expect(screen.getByRole("button", { name: /^Ask for changes/ })).toBeEnabled();
      expect(screen.getByText("Waiting for the reply to the last message, as it may change this.")).toBeInTheDocument();
      expect(screen.getByText("Needs review")).toBeInTheDocument();
    });

    it("its place was taken: outdated, never discarded by the person, and leads to the one that took it", async () => {
      const { show } = await card(task({ status: "cancelled", draft: null, replacedById: "t2" }));
      expect(await screen.findByText("A newer version took its place.")).toBeInTheDocument();
      expect(screen.getByText("Outdated")).toBeInTheDocument();
      expect(screen.queryByText("You discarded this. Nothing was kept.")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "See the newer one" }));
      expect(show).toHaveBeenCalledWith("t2");
    });

    it("in Arabic", async () => {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
      await card(task(), {}, approval(), { t1: { why: "changing", by: "p2" } });
      expect(await screen.findByText("قديمة")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "شوف الأحدث" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^وافق/ })).not.toBeInTheDocument();
    });
  });

  it("a person who may not approve sees why and no button; the API's answer decides", async () => {
    await card(task({ campaignId: null, campaignTitle: null, make: "shots", role: "designer" }), {}, approval({ effect: "kept", mayApprove: false }));
    expect(await screen.findByText("The account's owner or an admin answers this one.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Approve|Keep)/ })).not.toBeInTheDocument();
  });

  it("asking for changes sends the person's words, and says it costs credits; the same card then shows it being made", async () => {
    let move: (next: object) => void = () => undefined;
    let sent: unknown;
    const shown = await card(task(), {
      [`POST ${TASKS}/t1/changes`]: async (request) => {
        sent = await request.json();
        const next = task({ status: "changes_requested", changeNote: "Shorter" });
        move(next);
        return ok(next);
      },
    });
    move = shown.move;
    fireEvent.click(await screen.findByRole("button", { name: /^Ask for changes/ }));
    expect(screen.getByText(/uses credits/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Shorter" } });
    fireEvent.click(screen.getByRole("button", { name: "Send back" }));
    expect(await screen.findByText("Your Social manager is on it…")).toBeInTheDocument();
    expect(screen.getByText("It comes back to this card when it is ready.")).toBeInTheDocument();
    expect(sent).toMatchObject({ note: "Shorter" });
  });

  it("answered by someone else meanwhile: says so, and reads how it stands now", async () => {
    let move: (next: object) => void = () => undefined;
    const shown = await card(task(), {
      [`POST ${TASKS}/t1/approve`]: () => {
        move(task({ status: "approved" }));
        return apiError(409, "task_not_in_review");
      },
    });
    move = shown.move;
    fireEvent.click(await screen.findByRole("button", { name: /^Approve/ }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Approve/ })).not.toBeInTheDocument());
    expect(screen.getByText("Approved")).toBeInTheDocument();
  });

  it("failed: says why, and is run again", async () => {
    const shown = await card(task({ campaignId: null, campaignTitle: null, make: "shots", role: "designer", status: "failed", error: "failed", draft: null }), { [`POST ${TASKS}/t1/retry`]: () => ok(task()) });
    fireEvent.click(await screen.findByRole("button", { name: /^Run task/ }));
    await waitFor(() => expect(shown.sent("retry")).toHaveLength(1));
  });

  it("discarded, and deleted since", async () => {
    await card(task({ status: "cancelled", draft: null }));
    expect(await screen.findByText("You discarded this. Nothing was kept.")).toBeInTheDocument();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
    mockApi({ [`GET ${TASKS}`]: () => ok({ items: [], needsYou: 0 }), [`GET ${TASKS}/t1`]: () => apiError(404, "not_found") });
    await renderWithRouter(<TaskReviewCard workspaceId="w1" taskId="t1" />, "/w/w1");
    expect(await screen.findByText("This is no longer here: it was deleted, here or on its own page.")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await card(task());
    expect(await screen.findByRole("button", { name: /^وافق/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^اطلب تعديلات/ })).toBeInTheDocument();
  });
});
