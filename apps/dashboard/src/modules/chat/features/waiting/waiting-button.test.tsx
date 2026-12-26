import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { taskListQuery } from "@/modules/team";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { WaitingButton } from "./waiting-button";

vi.mock("../../shared/work-card", () => ({ WorkCard: ({ kind, id }: { kind: string; id: string }) => <p>{`card: ${kind} ${id}`}</p> }));

const WAITING = "GET /v1/workspaces/w1/chat/waiting";
const item = (kind: string, id: string, extra: object = {}) => ({ kind, id, state: "review", role: "designer", title: `Work ${id}`, campaignId: null, campaignTitle: null, chatId: null, at: "2026-01-12T09:00:00.000Z", ...extra });
const show = () => renderWithRouter(<WaitingButton workspaceId="w1" />, "/w/w1");

/** ai-and-chat.md, What's waiting for me */
describe("WaitingButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("counts what waits and lists it, a row opening its card; no message is sent", async () => {
    const requests = mockApi({ [WAITING]: () => ok({ items: [item("task", "t1", { campaignId: "k1", campaignTitle: "Spring sale" }), item("task", "t2", { campaignId: "k1", campaignTitle: "Spring sale" }), item("product_draft", "d1", { role: "store", state: "failed" })] }) });
    await show();
    fireEvent.click(await screen.findByRole("button", { name: "What's waiting for me: 3" }));
    const dialog = screen.getByRole("dialog", { name: "What's waiting for me" });
    const [campaign, product] = within(dialog).getAllByRole("button", { expanded: false });
    expect(campaign).toHaveTextContent(/Spring sale2 need review$/);
    expect(product).toHaveTextContent(/^Store manager · Product draftWork d1Stopped$/);
    fireEvent.click(campaign!);
    expect(within(dialog).getByText("card: campaign k1")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "All of the team's tasks" })).toHaveAttribute("href", "/w/w1/team/tasks");
    expect(requests.every((each) => each.method === "GET")).toBe(true);
  });

  it("is read again when the shell's list of tasks changes; what was answered here stays until it is closed", async () => {
    let items = [item("task", "t1")];
    mockApi({ [WAITING]: () => ok({ items }) });
    await show();
    act(() => void queryClient.setQueryData(taskListQuery("w1", {}).queryKey, { items: [], needsYou: 1 }));
    fireEvent.click(await screen.findByRole("button", { name: /^What's waiting for me/ }));
    fireEvent.click(screen.getByRole("button", { expanded: false }));
    items = [];
    act(() => void queryClient.setQueryData(taskListQuery("w1", {}).queryKey, { items: [], needsYou: 0 }));
    expect(await screen.findByText("No longer waiting")).toBeInTheDocument();
    expect(screen.getByText("card: task t1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("button")).not.toBeInTheDocument());
  });

  it("shows nothing when nothing waits; when it did not load, the list says why and tries again", async () => {
    const requests = mockApi({ [WAITING]: () => ok({ items: [] }) });
    const first = await show();
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    first.unmount();
    let fail = true;
    mockApi({ [WAITING]: () => (fail ? apiError(403, "forbidden") : ok({ items: [] })) });
    await show();
    fireEvent.click(await screen.findByRole("button", { name: "What's waiting for me" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("What waits for you did not load.");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/^Nothing waits for you\./)).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [WAITING]: () => ok({ items: [item("page", "g1")] }) });
    await show();
    expect(await screen.findByRole("button", { name: /^إيه اللي مستنيني/ })).toBeInTheDocument();
  });
});
