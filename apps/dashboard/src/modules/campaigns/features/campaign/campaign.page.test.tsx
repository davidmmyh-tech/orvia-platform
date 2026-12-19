import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { CampaignPage } from "./campaign.page";

const base = "/v1/workspaces/w1/campaigns";
const chat = "/v1/workspaces/w1/chat/conversations/c1";
const campaign = (extra: object = {}) => ({
  id: "k1",
  title: "Winter launch",
  goal: "Winter launch: push the gift sets",
  conversationId: "c1",
  state: "draft",
  summary: "",
  creditsUsed: 12,
  startedByName: "Test Owner",
  canDelete: true,
  createdAt: "2026-01-10T09:00:00.000Z",
  updatedAt: "2026-01-12T09:00:00.000Z",
  ...extra,
});
const list = () =>
  ok({ replies: "open", briefReady: true, pictures: false, maxPictures: 4, campaigns: [campaign()] });
const messages = () =>
  ok({
    conversation: { id: "c1", title: "Winter launch", createdAt: "2026-01-10T09:00:00.000Z", updatedAt: "2026-01-10T09:00:00.000Z" },
    messages: [],
  });
const loaded = (extra: object = {}) => ({
  [`GET ${base}`]: list,
  [`GET ${base}/k1`]: () => ok(campaign(extra)),
  [`GET ${chat}`]: messages,
});

const page = () =>
  renderWithRouter(
    <CampaignPage workspaceId="w1" campaignId="k1" account={meAccount()} />,
    "/w/w1/campaigns/k1",
  );

describe("CampaignPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the campaign's name, what it used, and its chat ready to write in", async () => {
    mockApi(loaded());
    await page();
    expect(await screen.findByRole("heading", { name: "Winter launch" })).toBeInTheDocument();
    expect(screen.getByText("Credits used: 12")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All campaigns" })).toHaveAttribute(
      "href",
      "/w/w1/campaigns",
    );
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Message" })).toBeEnabled());
  });

  it("the summary opens as text, and is corrected one step further", async () => {
    let sent: unknown;
    mockApi({
      ...loaded({ summary: "Goal: sell the gift sets." }),
      [`PUT ${base}/k1/summary`]: async (request) => {
        sent = await request.json();
        return ok(campaign({ summary: "Goal: sell before the holidays." }));
      },
    });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Summary" }));
    const dialog = await screen.findByRole("dialog", { name: "Working summary" });
    expect(within(dialog).getByText("Goal: sell the gift sets.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Correct it" }));
    const box = within(dialog).getByRole("textbox", { name: "Summary" });
    expect(box).toHaveValue("Goal: sell the gift sets.");
    expect(within(dialog).getByText("5 of 300 words")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "Goal: sell before the holidays." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save summary" }));
    await waitFor(() => expect(sent).toEqual({ summary: "Goal: sell before the holidays." }));
    // Back to the text, as saved.
    expect(await within(dialog).findByText("Goal: sell before the holidays.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("with no summary yet, says when one is written; over 300 words is caught before sending", async () => {
    const requests = mockApi(loaded());
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "Summary" }));
    const dialog = await screen.findByRole("dialog", { name: "Working summary" });
    expect(within(dialog).getByText(/No summary yet/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Write one" }));
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Summary" }), {
      target: { value: Array.from({ length: 301 }, () => "word").join(" ") },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save summary" }));
    expect(await within(dialog).findByText("This is too long.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "PUT")).toBe(false);
  });

  it("deletes the campaign after asking, and goes back to the list", async () => {
    const requests = mockApi({ ...loaded(), [`DELETE ${base}/k1`]: () => ({ status: 204 }) });
    const { router } = await page();
    fireEvent.click(await screen.findByRole("button", { name: "Delete campaign" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete this campaign?" });
    expect(requests.some((r) => r.method === "DELETE")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete campaign" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/w/w1/campaigns"));
  });

  it("says why deleting was refused, and offers no delete to who may not", async () => {
    mockApi({ ...loaded(), [`DELETE ${base}/k1`]: () => apiError(403, "forbidden") });
    const first = await page();
    fireEvent.click(await screen.findByRole("button", { name: "Delete campaign" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete this campaign?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete campaign" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    first.unmount();

    mockApi(loaded({ canDelete: false }));
    await page();
    await screen.findByRole("heading", { name: "Winter launch" });
    expect(screen.queryByRole("button", { name: "Delete campaign" })).not.toBeInTheDocument();
  });

  it("a campaign that is gone says so, with the way back", async () => {
    mockApi({ [`GET ${base}`]: list, [`GET ${base}/k1`]: () => apiError(404, "not_found") });
    await page();
    expect(await screen.findByText("This campaign is not here any more.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All campaigns" })).toHaveAttribute(
      "href",
      "/w/w1/campaigns",
    );
  });

  it("a failed load says so, and reads it again on request", async () => {
    let fail = true;
    mockApi({
      ...loaded(),
      [`GET ${base}/k1`]: () => (fail ? apiError(403, "forbidden") : ok(campaign())),
    });
    await page();
    expect(await screen.findByText("This did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Winter launch" })).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi(loaded());
    await page();
    expect(await screen.findByText("الرصيد المستخدم: 12")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "الملخص" })).toBeInTheDocument();
  });
});
