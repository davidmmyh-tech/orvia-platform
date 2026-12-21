import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import type { Channel } from "../../shared/channels.service";
import { ChannelsPage } from "./channels.page";

const base = "/v1/workspaces/w1/social/accounts";
const account = (channel: Channel, extra: object = {}) => ({ channel, state: "connected", handle: "totehouse", name: "Tote House", tiktok: null, connectedAt: "2026-01-10T09:00:00.000Z", ...extra });
const accounts = (list: object[] = [], open = true) => ok({ open, accounts: list });
const settled = vi.fn();
const page = (props: { canManage?: boolean; returning?: Channel | null } = {}) =>
  renderWithRouter(<ChannelsPage workspaceId="w1" canManage={props.canManage ?? true} returning={props.returning ?? null} onSettled={settled} />, "/w/w1/channels");
const row = (name: string) => screen.getByRole("heading", { level: 2, name }).closest("li")!;

describe("ChannelsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    settled.mockReset();
  });

  it("shows every channel with its account or what it needs; connecting leaves for the channel's sign-in", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    mockApi({ [`GET ${base}`]: () => accounts([account("instagram")]), [`POST ${base}/facebook/connect`]: () => ok({ signInUrl: "https://signin.example.test/facebook" }) });
    await page();
    expect(await screen.findByRole("heading", { level: 1, name: "Channels" })).toBeInTheDocument();
    expect(within(screen.getAllByRole("list")[0]!).getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Instagram", "Facebook", "TikTok", "LinkedIn"]);
    expect(within(row("Instagram")).getByText("Connected")).toBeInTheDocument();
    expect(within(row("Instagram")).getByText("Tote House")).toBeInTheDocument();
    expect(within(row("Instagram")).getByText("@totehouse")).toBeInTheDocument();
    expect(within(row("Instagram")).queryByRole("button", { name: "Connect Instagram" })).not.toBeInTheDocument();
    expect(within(row("Facebook")).getByText("Not connected")).toBeInTheDocument();
    expect(within(row("Facebook")).getByText(/A Page you are an admin or editor of/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Connect Facebook" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://signin.example.test/facebook"));
  });

  it("says why when the list does not load, and reads it again", async () => {
    let fail = true;
    mockApi({ [`GET ${base}`]: () => (fail ? apiError(403, "forbidden") : accounts()) });
    await page();
    expect(await screen.findByText("Your channels did not load.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 2, name: "TikTok" })).toBeInTheDocument();
  });

  it("a member sees the accounts and no way to change them", async () => {
    mockApi({ [`GET ${base}`]: () => accounts([account("linkedin")]) });
    await page({ canManage: false });
    expect(await screen.findByText(/The owner and admins of this account connect/)).toBeInTheDocument();
    expect(within(row("LinkedIn")).getByText("Connected")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Connect|Disconnect/ })).not.toBeInTheDocument();
  });

  it("while publishing is off nothing can be connected, and an account can still be disconnected", async () => {
    mockApi({ [`GET ${base}`]: () => accounts([account("instagram")], false) });
    await page();
    expect(await screen.findByText(/Publishing isn't open yet/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect Facebook" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Disconnect Instagram" })).toBeInTheDocument();
  });

  it("back from a sign-in that reaches several places, the person picks one; the account is then shown", async () => {
    let connected = false;
    let chosen: unknown = null;
    mockApi({
      [`GET ${base}`]: () => accounts(connected ? [account("facebook", { name: "Tote House Cairo", handle: null })] : []),
      [`GET ${base}/facebook/connection`]: () => ok({ state: "awaiting_choice", options: [{ id: "p1", name: "Tote House", kind: "page" }, { id: "p2", name: "Tote House Cairo", kind: "page" }], account: null }),
      [`POST ${base}/facebook/connection/choose`]: async (request) => {
        chosen = await request.json();
        connected = true;
        return ok({ state: "connected", options: [], account: account("facebook", { name: "Tote House Cairo", handle: null }) });
      },
    });
    await page({ returning: "facebook" });
    const dialog = await screen.findByRole("dialog", { name: "Where do your Facebook posts go?" });
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(within(dialog).getByRole("button", { name: "Use Tote House Cairo" }));
    await waitFor(() => expect(chosen).toEqual({ optionId: "p2" }));
    expect(await screen.findByText("Facebook is connected.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await within(row("Facebook")).findByText("Tote House Cairo")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(settled).toHaveBeenCalled();
  });

  it("back from a sign-in that failed, or is not finished, the page says so with what to do", async () => {
    let state = "awaiting_sign_in";
    mockApi({ [`GET ${base}`]: () => accounts(), [`GET ${base}/instagram/connection`]: () => ok({ state, options: [], account: null }) });
    await page({ returning: "instagram" });
    expect(await screen.findByText(/The Instagram sign-in isn't finished yet/)).toBeInTheDocument();
    state = "failed";
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(await screen.findByText("Instagram was not connected. Nothing changed.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start again" })).toBeInTheDocument();
  });

  it("an account that lost its sign-in says so and is connected again; disconnecting asks once more and says why when it failed", async () => {
    let fail = true;
    let gone = false;
    const requests = mockApi({
      [`GET ${base}`]: () => accounts(gone ? [] : [account("linkedin", { state: "reconnect_needed" })]),
      [`DELETE ${base}/linkedin`]: () => {
        if (fail) return apiError(503, "social_unavailable");
        gone = true;
        return { status: 204 };
      },
    });
    await page();
    await screen.findByRole("heading", { level: 2, name: "LinkedIn" });
    expect(within(row("LinkedIn")).getByText(/no longer accepts the sign-in/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect LinkedIn again" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Disconnect LinkedIn" }));
    const dialog = await screen.findByRole("dialog", { name: "Disconnect LinkedIn?" });
    expect(requests.filter((request) => request.method === "DELETE")).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }));
    expect(await within(dialog).findByText(/We couldn't reach the channel just now/)).toBeInTheDocument();
    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(row("LinkedIn")).findByText("Not connected")).toBeInTheDocument();
  });

  it("TikTok waits for the person's own choices: nothing is chosen for them, and they must agree", async () => {
    let saved: unknown = null;
    mockApi({
      [`GET ${base}`]: () => accounts([account("tiktok", saved ? { tiktok: { audience: "SELF_ONLY", allowComments: false } } : {})]),
      [`GET ${base}/tiktok/options`]: () => ok({ audiences: ["PUBLIC_TO_EVERYONE", "SELF_ONLY", "SOMETHING_NEW"] }),
      [`PUT ${base}/tiktok/choices`]: async (request) => {
        saved = await request.json();
        return ok(account("tiktok", { tiktok: { audience: "SELF_ONLY", allowComments: false } }));
      },
    });
    await page();
    await screen.findByRole("heading", { level: 2, name: "TikTok" });
    expect(within(row("TikTok")).getByText("One more step")).toBeInTheDocument();
    fireEvent.click(within(row("TikTok")).getByRole("button", { name: "Choose" }));
    const dialog = await screen.findByRole("dialog", { name: "Your TikTok posts" });
    const audience = await within(dialog).findByRole("combobox", { name: "Who can see your posts" });
    expect(audience).toHaveTextContent("Choose one");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(audience).toHaveAttribute("aria-invalid", "true"));
    expect(within(dialog).getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
    expect(saved).toBeNull();

    fireEvent.click(audience);
    const options = await screen.findByRole("listbox");
    expect(within(options).getAllByRole("option").map((option) => option.textContent)).toEqual(["Everyone", "Only you", "SOMETHING_NEW"]);
    fireEvent.click(within(options).getByRole("option", { name: "Only you" }));
    fireEvent.click(within(dialog).getByRole("checkbox"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saved).toEqual({ audience: "SELF_ONLY", allowComments: false, agreed: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(row("TikTok")).findByText("Seen by: Only you, comments off.")).toBeInTheDocument();
  });
});
