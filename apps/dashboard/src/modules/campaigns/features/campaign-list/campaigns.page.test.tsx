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
  ok({ replies: "open", briefReady: true, pictures: true, maxPictures: 4, campaigns: [], ...extra });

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

  it("starts a campaign from a goal and opens it", async () => {
    const requests = mockApi({
      [`GET ${base}`]: () => list(),
      [`POST ${base}`]: () => ok(campaign(), 201),
    });
    const { router } = await page();
    fireEvent.click(await screen.findByRole("button", { name: "New campaign" }));
    // An empty goal is caught before anything is sent.
    fireEvent.click(screen.getByRole("button", { name: "Start campaign" }));
    expect(await screen.findByText("Fill this in.")).toBeInTheDocument();
    expect(requests.some((r) => r.method === "POST")).toBe(false);

    fireEvent.change(screen.getByLabelText("The goal"), { target: { value: " Winter launch " } });
    fireEvent.click(screen.getByRole("button", { name: "Start campaign" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/w/w1/campaigns/k1"));
    const sent = requests.find((r) => r.method === "POST")!;
    expect(await sent.json()).toEqual({ goal: "Winter launch" });
  });

  it("shows why a campaign did not start", async () => {
    mockApi({
      [`GET ${base}`]: () => list(),
      [`POST ${base}`]: () => apiError(409, "brief_incomplete"),
    });
    await page();
    fireEvent.click(await screen.findByRole("button", { name: "New campaign" }));
    fireEvent.change(screen.getByLabelText("The goal"), { target: { value: "Winter launch" } });
    fireEvent.click(screen.getByRole("button", { name: "Start campaign" }));
    expect(await screen.findByText(/Finish preparing this workspace first/)).toBeInTheDocument();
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
