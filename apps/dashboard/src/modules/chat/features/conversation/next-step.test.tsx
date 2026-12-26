import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useQueryClient } from "@tanstack/react-query";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { waitingQuery } from "../../shared/chat-queries";
import { FollowUp } from "./follow-up";
import { Suggestions } from "./suggestions";

const WAITING = "GET /v1/workspaces/w1/chat/waiting";
const SUGGEST = "GET /v1/workspaces/w1/chat/suggestions";
const item = (more: object = {}) => ({ kind: "task", id: "t1", state: "review", role: "designer", title: "Pictures", campaignId: null, campaignTitle: null, chatId: "c1", at: "2026-12-26T10:00:00.000Z", ...more });

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("FollowUp", () => {
  const onShow = vi.fn();
  const onNext = vi.fn();
  function Chat() {
    const client = useQueryClient();
    return (
      <>
        <FollowUp workspaceId="w1" conversationId="c1" campaignId={null} messages={[]} onShow={onShow} onNext={onNext} />
        <button type="button" onClick={() => void client.invalidateQueries({ queryKey: waitingQuery("w1").queryKey })}>
          read again
        </button>
      </>
    );
  }

  it("leads to what is ready, and once it is answered offers what comes next", async () => {
    let items = [item(), item({ id: "t2", state: "failed" }), item({ id: "t3", chatId: "another" })];
    mockApi({ [WAITING]: () => ok({ items }) });
    renderWithApp(<Chat />);
    expect(await screen.findByText("Something you asked for here is ready for your review. One stopped and needs you.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    expect(onShow).toHaveBeenCalledWith("t1");
    items = [item({ id: "t3", chatId: "another" })];
    fireEvent.click(screen.getByRole("button", { name: "read again" }));
    fireEvent.click(await screen.findByRole("button", { name: "What's next?" }));
    expect(onNext).toHaveBeenCalledWith("What should we do next?");
  });

  it("says nothing in a chat that has nothing waiting", async () => {
    const requests = mockApi({ [WAITING]: () => ok({ items: [item({ chatId: "another" })] }) });
    renderWithApp(<Chat />);
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(screen.queryByRole("button", { name: /Review|next/ })).toBeNull();
  });
});

describe("Suggestions", () => {
  const items = [
    { kind: "discount_ending", ref: "d1", name: { en: "EID20", ar: "EID20" }, at: "2026-12-29T10:00:00.000Z" },
    { kind: "new_product", ref: "p1", name: { en: "Leather tote", ar: "شنطة جلد" }, at: null },
  ];

  it("writes the message for the person to send, and stays away once put aside", async () => {
    mockApi({ [SUGGEST]: () => ok({ items }) });
    const onPick = vi.fn();
    const view = renderWithApp(<Suggestions workspaceId="w1" onPick={onPick} />);
    fireEvent.click(await screen.findByRole("button", { name: /^Write the message: Leather tote is new/ }));
    expect(onPick).toHaveBeenCalledWith("Plan a campaign to introduce our new product: Leather tote.");
    fireEvent.click(screen.getByRole("button", { name: /^Put aside: Leather tote/ }));
    expect(screen.queryByText(/Leather tote/)).toBeNull();
    view.unmount();
    renderWithApp(<Suggestions workspaceId="w1" onPick={onPick} />);
    expect(await screen.findByText(/^EID20 ends on /)).toBeInTheDocument();
    expect(screen.queryByText(/Leather tote/)).toBeNull();
  });

  it("is written in Arabic, and is never an error", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [SUGGEST]: () => ok({ items: [items[1]] }) });
    const view = renderWithApp(<Suggestions workspaceId="w1" onPick={vi.fn()} />);
    expect(await screen.findByText("شنطة جلد جديد في متجرك، ومفيش حملة بتتكلم عنه.")).toBeInTheDocument();
    view.unmount();
    mockApi({ [SUGGEST]: () => apiError(500, "internal_error") });
    const failed = renderWithApp(<Suggestions workspaceId="w1" onPick={vi.fn()} />);
    expect(failed.container.querySelector("section")).toBeNull();
  });
});
