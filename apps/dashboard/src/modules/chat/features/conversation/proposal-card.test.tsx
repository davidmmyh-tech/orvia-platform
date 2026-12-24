import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import type { ChatProposal } from "../../shared/chat.service";
import { ProposalCard } from "./proposal-card";

const base = "/v1/workspaces/w1/chat/proposals/p1";
const campaign = (extra: Partial<ChatProposal> = {}): ChatProposal => ({
  id: "p1",
  kind: "campaign",
  payload: { goal: "Spring sale", tasks: [{ role: "web", what: "A page for the sale" }, { role: "social", what: "Three posts", waitsFor: 1 }] },
  status: "open",
  errorCode: null,
  result: null,
  notes: [],
  canConfirm: true,
  ...extra,
});
const card = (proposal: ChatProposal) => renderWithRouter(<ProposalCard workspaceId="w1" conversationId="c1" proposal={proposal} />, "/w/w1/chat");

/** ai-and-chat.md, Proposals */
describe("ProposalCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a proposed campaign with each task and who makes it, and confirms it", async () => {
    const requests = mockApi({ [`POST ${base}/confirm`]: () => ok(campaign({ status: "confirmed", result: { target: "campaign", id: "k1" } })) });
    await card(campaign());
    const section = screen.getByRole("region", { name: "A campaign for your team" });
    expect(within(section).getByText("Spring sale")).toBeInTheDocument();
    expect(within(section).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["1.Web designer: A page for the sale", "2.Social manager: Three posts (after task 1)"]);
    fireEvent.click(within(section).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(requests.some((request) => request.method === "POST" && request.url.endsWith("/confirm"))).toBe(true));
  });

  it("says what confirming will not do by itself, while there is still something to decide", async () => {
    mockApi({});
    await card(campaign({ notes: ["no_social_account", "pictures_without_product"] }));
    expect(screen.getByText(/No social account is connected yet/)).toBeInTheDocument();
    expect(screen.getByText(/You sent no photo of the product/)).toBeInTheDocument();
  });

  it("once confirmed, says it is with the team and leads to the work", async () => {
    await card(campaign({ status: "confirmed", result: { target: "campaign", id: "k1" } }));
    expect(screen.getByText("With your team")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open the campaign's plan/ })).toHaveAttribute("href", "/w/w1/campaigns/k1/plan");
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
  });

  it("says why confirming was refused, and offers it again; dismisses it", async () => {
    const requests = mockApi({ [`POST ${base}/confirm`]: () => apiError(403, "credits_exhausted"), [`POST ${base}/dismiss`]: () => ok(campaign({ status: "dismissed" })) });
    await card(campaign({ status: "failed", errorCode: "store_not_set_up" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/AI credits/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    await waitFor(() => expect(requests.some((request) => request.url.endsWith("/dismiss"))).toBe(true));
  });

  it("tells a member that the owner or an admin confirms the site's work, and offers only Not now", async () => {
    await card(campaign({ kind: "site_fill", payload: { note: "Warm and simple", pictures: true }, canConfirm: false }));
    expect(screen.getByRole("region", { name: "A draft of your store's site" })).toHaveTextContent("Warm and simple");
    expect(screen.getByText("The account's owner or an admin confirms this.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
  });

  it("speaks Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    await card(campaign({ kind: "page", payload: { title: "هدايا", note: "صفحة للهدايا" } }));
    expect(screen.getByRole("region", { name: "صفحة جديدة لمتجرك" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "أكّد" })).toBeInTheDocument();
  });

  it("is changed before confirming: a task's words, or a task taken out", async () => {
    let sent: unknown;
    mockApi({ [`PUT ${base}`]: async (request) => { sent = await request.json(); return ok(campaign({ payload: (sent as { payload: Record<string, unknown> }).payload })); } });
    await card(campaign());
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    const dialog = await screen.findByRole("dialog", { name: "Change before confirming" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "1. Web designer" }), { target: { value: "A page for the gift sets" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove task 2" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toEqual({ payload: { goal: "Spring sale", tasks: [{ role: "web", what: "A page for the gift sets", waitsFor: null }] } }));
  });
});
