import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { SocialPublishing } from "./social-publishing";

const stat = (label: string) => screen.getByText(label).closest("div")!.parentElement!;
const STATES = ["scheduled", "publishing", "published", "failed", "missed"];
const post = (id: string, extra: object) => ({ id, accountId: "a1", workspaceId: "w1", workspaceName: "Tote House", channel: "instagram", state: "failed", reason: "channel_refused", stuck: false, scheduledAt: "2027-01-02T09:00:00.000Z", updatedAt: "2027-01-02T09:01:00.000Z", ...extra });
const view = (attention: object[], extra: object = {}) => ({
  providerConfigured: true,
  byState: STATES.map((state, index) => ({ state, posts: index + 1 })),
  byReason: [
    { reason: "no_account", posts: 3 },
    { reason: "channel_refused", posts: 1 },
  ],
  stuck: 1,
  stuckMinutes: 15,
  byChannel: [
    { channel: "instagram", accounts: 8, reconnectNeeded: 1 },
    { channel: "facebook", accounts: 5, reconnectNeeded: 0 },
    { channel: "tiktok", accounts: 2, reconnectNeeded: 0 },
    { channel: "linkedin", accounts: 0, reconnectNeeded: 0 },
  ],
  attention,
  ...extra,
});
const all = [post("p1", {}), post("p2", { channel: "facebook", state: "missed", reason: "missed", workspaceName: "Second Shop" }), post("p3", { channel: null, state: "publishing", reason: null, stuck: true })];
const page = () => renderWithApp(<SocialPublishing accountLink={(accountId) => <a href={`/accounts/${accountId}`}>Open account</a>} />);
const row = (name: string) => screen.getByRole("button", { name }).closest("tr")!;

describe("SocialPublishing", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows posts per state, accounts by channel, and why each post needs someone", async () => {
    mockApi({ "GET /v1/admin/social": () => ok(view(all)) });
    page();
    expect(await screen.findByText("Stuck (publishing over 15 minutes)")).toBeInTheDocument();
    expect(within(stat("Published")).getByText("3")).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Instagram" }).closest("tr")!).getByText("8")).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Its channel has no connected account" }).closest("tr")!).getByText("3")).toBeInTheDocument();

    const failed = row("Send again: Instagram post of Tote House");
    expect(within(failed).getByText("The channel refused it")).toBeInTheDocument();
    expect(within(failed).getByRole("link", { name: "Open account" })).toHaveAttribute("href", "/accounts/a1");
    expect(within(row("Send again: Facebook post of Second Shop")).getByText("Missed")).toBeInTheDocument();
    // A post still publishing is asked about by the worker: there is nothing to send again.
    expect(screen.getByText("Stuck").closest("tr")).not.toBeNull();
    expect(within(screen.getByText("Stuck").closest("tr")!).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/No social provider is configured/)).not.toBeInTheDocument();
  });

  it("sends a post again and shows what the API answered; says when it was refused", async () => {
    let refuse = true;
    const requests = mockApi({
      "GET /v1/admin/social": () => ok(view(all)),
      "POST /v1/admin/social/posts/p1/retry": () => (refuse ? apiError(409, "post_not_sendable") : ok(view([all[1]!, all[2]!]))),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Send again: Instagram post of Tote House" }));
    expect(await screen.findByText("This post didn't fail, so there is nothing to send again.")).toBeInTheDocument();
    refuse = false;
    fireEvent.click(screen.getByRole("button", { name: "Send again: Instagram post of Tote House" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Send again: Instagram post of Tote House" })).not.toBeInTheDocument());
    expect(requests.filter((request) => request.method === "POST")).toHaveLength(2);
  });

  it("says when no provider is configured, when nothing needs anyone, and when the numbers did not load", async () => {
    let fail = true;
    mockApi({ "GET /v1/admin/social": () => (fail ? apiError(403, "forbidden") : ok(view([], { providerConfigured: false, byReason: [] }))) });
    page();
    expect(await screen.findByText("The publishing numbers could not be read.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/No social provider is configured/)).toBeInTheDocument();
    expect(screen.getByText("No post is failed, missed or stuck.")).toBeInTheDocument();
    expect(screen.getByText("No post failed or was missed.")).toBeInTheDocument();
  });
});
