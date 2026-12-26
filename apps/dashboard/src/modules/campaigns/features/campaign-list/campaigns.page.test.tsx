import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { meAccount } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { CampaignsPage } from "./campaigns.page";

const base = "/v1/workspaces/w1/campaigns";
const campaign = (extra: object = {}) => ({
  id: "k1",
  title: "Winter launch",
  goal: "Winter launch",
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
const list = (extra: object = {}) =>
  ok({ replies: "open", briefReady: true, pictures: true, maxPictures: 4, voice: false, campaigns: [], ...extra });

const page = (account = meAccount()) =>
  renderWithRouter(<CampaignsPage workspaceId="w1" account={account} />, "/w/w1/campaigns");

describe("CampaignsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("lists the campaigns with when each was last worked on and what it used", async () => {
    mockApi({
      [`GET ${base}`]: () =>
        list({ campaigns: [campaign(), campaign({ id: "k2", title: "Ramadan offers" })] }),
    });
    await page();
    expect(await screen.findByRole("link", { name: /Winter launch/ })).toHaveAttribute(
      "href",
      "/w/w1/campaigns/k1",
    );
    expect(screen.getByRole("link", { name: /Ramadan offers/ })).toBeInTheDocument();
    expect(screen.getAllByText("Last worked on Jan 12, 2026 · Credits used: 12")).toHaveLength(2);
  });

  it("with none yet, says so and what to do next", async () => {
    mockApi({ [`GET ${base}`]: () => list() });
    await page();
    expect(await screen.findByText("No campaigns yet")).toBeInTheDocument();
    expect(screen.getByText(/Start one with a goal/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New campaign" })).toBeInTheDocument();
  });

  it("a new campaign's goal opens in the Team chat; nothing is created here", async () => {
    const requests = mockApi({ [`GET ${base}`]: () => list() });
    const { router } = await page();
    fireEvent.click(await screen.findByRole("button", { name: "New campaign" }));
    // The window says where the goal goes.
    expect(screen.getByText(/It opens in the Team chat, ready to send/)).toBeInTheDocument();
    // An empty goal is caught before anything happens.
    fireEvent.click(screen.getByRole("button", { name: "Open in the Team chat" }));
    expect(await screen.findByText("Fill this in.")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/w/w1/campaigns");

    fireEvent.change(screen.getByLabelText("The goal"), { target: { value: " Winter launch " } });
    fireEvent.click(screen.getByRole("button", { name: "Open in the Team chat" }));
    // The chat, with the goal in its address for the composer to open with.
    await waitFor(() => expect(router.state.location.pathname).toBe("/w/w1"));
    expect(router.state.location.search).toEqual({ goal: "Winter launch" });
    // The campaign exists once the chat's card is confirmed: this page asks the API for nothing more.
    expect(requests.every((r) => r.method === "GET")).toBe(true);
  });

  it("until the workspace is prepared, sends managers to prepare it and offers no start", async () => {
    mockApi({ [`GET ${base}`]: () => list({ briefReady: false }) });
    await page();
    expect(await screen.findByText("Prepare this workspace first")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Prepare the workspace" })).toHaveAttribute(
      "href",
      "/w/w1/brief",
    );
    expect(screen.queryByRole("button", { name: "New campaign" })).not.toBeInTheDocument();
  });

  it("a member is told who can prepare the workspace", async () => {
    mockApi({ [`GET ${base}`]: () => list({ briefReady: false }) });
    await page(meAccount({ role: "member" }));
    expect(await screen.findByText(/Ask the account's owner or an admin/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Prepare the workspace" })).not.toBeInTheDocument();
  });

  it("while chat is off, campaigns stay listed and none starts", async () => {
    mockApi({ [`GET ${base}`]: () => list({ replies: "closed", campaigns: [campaign()] }) });
    await page();
    expect(await screen.findByText("Chat isn't open yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Winter launch/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New campaign" })).not.toBeInTheDocument();
  });

  it("says when the list did not load, and reads it again on request", async () => {
    let fail = true;
    mockApi({ [`GET ${base}`]: () => (fail ? apiError(403, "forbidden") : list()) });
    await page();
    expect(await screen.findByText("This did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No campaigns yet")).toBeInTheDocument();
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${base}`]: () => list() });
    await page();
    expect(await screen.findByRole("heading", { name: "الحملات" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "حملة جديدة" })).toBeInTheDocument();
  });
});
