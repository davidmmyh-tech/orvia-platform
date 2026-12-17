import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { SocialAnalytics } from "./social-analytics";

const url = "/v1/admin/social/analytics";
const stat = (label: string) => screen.getByRole("group", { name: label });
const history = (socialAccountId: string, extra: object = {}) => ({ socialAccountId, accountId: "a1", workspaceId: "w1", workspaceName: "Test workspace 1", channel: "instagram", attempts: 3, endedAt: "2027-01-02T09:00:00.000Z", ...extra });
const view = (failed: object[], extra: object = {}) => ({
  byHistory: ["waiting", "importing", "ready", "failed"].map((state, index) => ({ state, accounts: index + 1 })),
  notRead: 2,
  notReadHours: 24,
  readsDone: 1240,
  readsFailed: 7,
  picturesCopied: 310,
  picturesRefused: 5,
  posts: 18200,
  dailyRows: 96400,
  pictures: 15100,
  pictureBytes: 3 * 1024 * 1024 * 1024,
  failed,
  ...extra,
});
const all = [history("s1"), history("s2", { channel: "linkedin", workspaceName: "Test workspace 2", accountId: "a2", endedAt: null })];
const page = () => renderWithApp(<SocialAnalytics accountLink={(accountId) => <a href={`/accounts/${accountId}`}>Open account</a>} />);
const row = (name: string) => screen.getByRole("button", { name }).closest("tr")!;

describe("SocialAnalytics", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the loader, then where the histories stand, what was read, what is stored and each failed history", async () => {
    mockApi({ [`GET ${url}`]: () => ok(view(all)) });
    page();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { level: 2, name: "Social analytics" })).toBeInTheDocument();
    expect(within(await screen.findByRole("group", { name: "Histories brought in" })).getByText("3")).toBeInTheDocument();
    expect(within(stat("Histories failed")).getByText("4")).toBeInTheDocument();
    expect(within(stat("Channels not read for over 24 hours")).getByText("2")).toBeInTheDocument();
    expect(within(stat("Reads that worked")).getByText("1,240")).toBeInTheDocument();
    expect(within(stat("Reads that failed")).getByText("7")).toBeInTheDocument();
    expect(within(stat("Channel posts stored")).getByText("18,200")).toBeInTheDocument();
    expect(within(stat("Size of the pictures")).getByText(/3\s?GB/)).toBeInTheDocument();

    const first = row("Import again: Instagram history of Test workspace 1");
    expect(within(first).getByRole("link", { name: "Open account" })).toHaveAttribute("href", "/accounts/a1");
    expect(within(first).getByText("3")).toBeInTheDocument();
    expect(within(row("Import again: LinkedIn history of Test workspace 2")).getByText("Unknown")).toBeInTheDocument();
  });

  it("says so when no history failed", async () => {
    mockApi({ [`GET ${url}`]: () => ok(view([])) });
    page();
    expect(await screen.findByText("No history failed.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Import again/ })).not.toBeInTheDocument();
  });

  it("says the numbers could not be read, and reads them again", async () => {
    let fail = true;
    mockApi({ [`GET ${url}`]: () => (fail ? apiError(403, "forbidden") : ok(view([]))) });
    page();
    expect(await screen.findByText("The analytics numbers could not be read.")).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No history failed.")).toBeInTheDocument();
  });

  it("brings a history in again and shows what the API answered; says when it was refused", async () => {
    let refuse = true;
    const requests = mockApi({
      [`GET ${url}`]: () => ok(view(all)),
      [`POST ${url}/accounts/s1/import`]: () => (refuse ? apiError(403, "social_closed") : ok(view([all[1]!]))),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Import again: Instagram history of Test workspace 1" }));
    const refused = await screen.findByRole("alert");
    expect(refused.textContent).not.toBe("");
    expect(refused).not.toHaveTextContent("social_closed");
    // What was there stays.
    expect(screen.getByRole("button", { name: "Import again: Instagram history of Test workspace 1" })).toBeEnabled();

    refuse = false;
    fireEvent.click(screen.getByRole("button", { name: "Import again: Instagram history of Test workspace 1" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Import again: Instagram history of Test workspace 1" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Import again: LinkedIn history of Test workspace 2" })).toBeInTheDocument();
    expect(requests.filter((request) => request.method === "POST")).toHaveLength(2);
  });
});
