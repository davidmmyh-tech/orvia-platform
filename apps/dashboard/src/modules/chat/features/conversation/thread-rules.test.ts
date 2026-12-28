import { describe, expect, it } from "vitest";
import type { ChatMessage, ChatProposal, ChatProposalItem } from "../../shared/chat.service";
import { answeredAfter, aroundReply, beforeLastSaid, heldCards, holdsOf, isUndecided, newestCards, withMessage } from "./thread-rules";

const at = (minute: number) => `2026-01-10T09:${String(minute).padStart(2, "0")}:00.000Z`;
const message = (id: string, role: "user" | "assistant", minute: number, proposals: ChatProposal[] = []): ChatMessage => ({ id, role, content: id, status: "complete", mine: role === "user", authorName: role === "user" ? "Test Owner" : null, pictures: [], choices: [], credits: null, feedback: null, proposals, createdAt: at(minute) }) as ChatMessage;
const item = (extra: Partial<ChatProposalItem> = {}): ChatProposalItem => ({ kind: "product_work", role: "designer", payload: {}, state: "waiting", target: null, targetId: null, targetIds: [], replaces: [], errorCode: null, ...extra });
const started = (...ids: string[]) => item({ state: "started", target: "product_work", targetId: ids[0]!, targetIds: ids });
const card = (id: string, items: ChatProposalItem[], extra: Partial<ChatProposal> = {}): ChatProposal => ({ id, items, status: "open", standing: "current", replacedById: null, notes: [], dropped: [], canConfirm: true, ...extra });
const ids = (messages: readonly ChatMessage[]) => messages.map((each) => each.id);

/** ai-and-chat.md, A reply goes on */
describe("a chat while a reply is written in it", () => {
  const chat = [message("ask", "user", 1), message("more", "user", 3)];

  it("puts a saved message where its time says, once", () => {
    expect(ids(withMessage(chat, message("reply", "assistant", 2)))).toEqual(["ask", "reply", "more"]);
    expect(ids(withMessage(chat, message("last", "user", 4)))).toEqual(["ask", "more", "last"]);
    // The chat was read again before the reply's own answer came: it is there already.
    expect(ids(withMessage(chat, message("more", "user", 9)))).toEqual(["ask", "more"]);
  });

  it("what is said while a reply is written goes below it", () => {
    const { above, below } = aroundReply(chat, "ask");
    expect([ids(above), ids(below)]).toEqual([["ask"], ["more"]]);
    // Not known which message it answers: it comes last.
    expect(ids(aroundReply(chat, null).above)).toEqual(["ask", "more"]);
    expect(ids(aroundReply(chat, "gone").above)).toEqual(["ask", "more"]);
  });

  it("knows whether a message was answered", () => {
    expect(answeredAfter(chat, "ask")).toBe(false);
    expect(answeredAfter([...chat, message("reply", "assistant", 4)], "more")).toBe(true);
    expect(answeredAfter([message("reply", "assistant", 0), ...chat], "more")).toBe(false);
    expect(answeredAfter(chat, "gone")).toBe(false);
  });
});

/** ai-and-chat.md, When a card is outdated */
describe("which cards and which work wait, or are outdated", () => {
  const chat = [message("ask", "user", 1), message("offer", "assistant", 2, [card("p1", [item()])]), message("change", "user", 3)];

  it("only what came before the last thing a person said waits for its reply", () => {
    expect(beforeLastSaid(chat, false)).toBe(2);
    expect([...heldCards(chat, false)]).toEqual(["p1"]);
    // Nothing was said after the card.
    expect([...heldCards(chat.slice(0, 2), false)]).toEqual([]);
    // A message is on its way, and is not among the ones read yet.
    expect([...heldCards(chat.slice(0, 2), true)]).toEqual(["p1"]);
    expect(beforeLastSaid([], false)).toBe(0);
  });

  it("a card that was answered, or that another took the place of, waits for nothing", () => {
    expect(isUndecided(card("p", [item()]))).toBe(true);
    expect(isUndecided(card("p", [item()], { status: "failed" }))).toBe(true);
    expect(isUndecided(card("p", [item()], { status: "partial" }))).toBe(true);
    expect(isUndecided(card("p", [item()], { status: "confirmed" }))).toBe(false);
    expect(isUndecided(card("p", [item()], { status: "dismissed" }))).toBe(false);
    expect(isUndecided(card("p", [item()], { status: "dismissed", standing: "replaced", replacedById: "p2" }))).toBe(false);
  });

  it("while a reply is written, the drafts of the last work before what was said may still change; older work does not wait", () => {
    const worked = [message("a", "user", 1), message("b", "assistant", 2, [card("p1", [started("old")], { status: "confirmed" })]), message("c", "assistant", 3, [card("p2", [started("t1", "t2")], { status: "confirmed" })]), message("d", "user", 4)];
    expect([...holdsOf(worked, true, false)]).toEqual([["t1", { why: "answering" }], ["t2", { why: "answering" }]]);
    expect(holdsOf(worked, false, false).size).toBe(0);
  });

  it("the work a card that waits would take the place of is changing, by that card; once it is answered, no longer", () => {
    const changed = (status: ChatProposal["status"], extra: Partial<ChatProposal> = {}) => [message("b", "assistant", 2, [card("p1", [started("t1")], { status: "confirmed" })]), message("c", "user", 3), message("d", "assistant", 4, [card("p2", [item({ replaces: ["t1"] })], { status, ...extra })])];
    expect([...holdsOf(changed("open"), false, false)]).toEqual([["t1", { why: "changing", by: "p2" }]]);
    // The newer card says more than the reply on its way.
    expect(holdsOf(changed("open"), true, true).get("t1")).toEqual({ why: "changing", by: "p2" });
    expect(holdsOf(changed("dismissed"), false, false).size).toBe(0);
    expect(holdsOf(changed("dismissed", { standing: "replaced", replacedById: "p3" }), false, false).size).toBe(0);
  });

  it("work in several cards is in the newest of them", () => {
    const moved = [message("a", "assistant", 1, [card("p1", [started("t1", "t2")], { status: "confirmed" })]), message("b", "assistant", 2, [card("p2", [started("t1")], { status: "confirmed" })])];
    expect([...newestCards(moved)]).toEqual([["t1", "p2"], ["t2", "p1"]]);
  });
});
