import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { overview } from "../../shared/analytics-fixtures";
import { SocialWeek } from "./social-week";

const OVERVIEW = "GET /v1/workspaces/w1/analytics/overview";
const show = () => renderWithRouter(<SocialWeek workspaceId="w1" />, "/w/w1");

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

/** workspace-home.md, Social */
describe("SocialWeek", () => {
  it("shows four numbers of the last 7 days", async () => {
    const requests = mockApi({ [OVERVIEW]: () => ok(overview()) });
    await show();
    expect(await screen.findByRole("group", { name: "Reach" })).toHaveTextContent("1.2K");
    expect(screen.getAllByRole("group").map((group) => group.getAttribute("aria-label"))).toEqual(["Followers", "Reach", "Engagements", "Engagement rate"]);
    expect(new URL(requests[0]!.url).searchParams.get("period")).toBe("7d");
  });

  it("leads to connecting a channel when none is", async () => {
    mockApi({ [OVERVIEW]: () => ok(overview({ channels: [] })) });
    await show();
    expect(await screen.findByText("No channel is connected yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Connect a channel" })).toHaveAttribute("href", "/w/w1/channels");
  });

  it("says when the numbers did not load", async () => {
    mockApi({ [OVERVIEW]: () => apiError(500, "internal_error") });
    await show();
    expect(await screen.findByText(/Your social numbers did not load\./, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
