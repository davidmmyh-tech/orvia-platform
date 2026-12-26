import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  ok({ replies: "open", briefReady: true, pictures: false, maxPictures: 4, voice: false, campaigns: [campaign()] });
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

const page = (props: { planOpen?: boolean; work?: ReactNode } = {}) =>
  renderWithRouter(
    <CampaignPage workspaceId="w1" campaignId="k1" {...props} />,
    "/w/w1/campaigns/k1",
  );

describe("CampaignPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows the campaign's name, what it used, and the way to its Team chat", async () => {
    mockApi(loaded());
    await page();
    expect(await screen.findByRole("heading", { name: "Winter launch" })).toBeInTheDocument();
    expect(screen.getByText("Credits used: 12")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All campaigns" })).toHaveAttribute(
      "href",
      "/w/w1/campaigns",
    );
    expect(screen.getByRole("link", { name: "Talk about it in the Team chat" })).toHaveAttribute("href", expect.stringMatching(/^\/w\/w1\?c=/));
  });

  it("shows where its work stands, handed in by the route, and that its posts reach the calendar once it is created", async () => {
    mockApi(loaded({ state: "preparing" }));
    await page({ planOpen: true, work: <p>The team's part</p> });
    expect(await screen.findByText("The team's part")).toBeInTheDocument();
    expect(screen.getByText("The posts made for this campaign reach your calendar once every task of it is approved.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the calendar" })).toHaveAttribute("href", "/w/w1/calendar");
    expect(screen.getByRole("link", { name: "Plan" })).toHaveAttribute("href", "/w/w1/campaigns/k1/plan");
  });

  it("a created campaign says its posts are on the calendar; with the team off, neither the plan nor the calendar is offered", async () => {
    mockApi(loaded({ state: "created" }));
    const first = await page({ planOpen: true });
    expect(await screen.findByText("This campaign is created: the posts made for it are on your calendar.")).toBeInTheDocument();
    first.unmount();

    mockApi(loaded({ state: "created" }));
    await page({ planOpen: false, work: <p>Why the team is off</p> });
    expect(await screen.findByText("Why the team is off")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open the calendar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Plan" })).not.toBeInTheDocument();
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
    const first = await page();
    expect(await screen.findByText("الرصيد المستخدم: 12")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "الملخص" })).toBeInTheDocument();
    first.unmount();
    mockApi(loaded());
    await page({ planOpen: true });
    expect(await screen.findByRole("link", { name: "افتح التقويم" })).toHaveAttribute("href", "/w/w1/calendar");
  });
});
