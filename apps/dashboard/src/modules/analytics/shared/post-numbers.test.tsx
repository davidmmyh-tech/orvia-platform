import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { post } from "./analytics-fixtures";
import { PostNumbers } from "./post-numbers";

const url = "/v1/workspaces/w1/analytics/own-posts/p1";
const numbers = () => renderWithRouter(<PostNumbers workspaceId="w1" postId="p1" />, "/w/w1/calendar");

describe("PostNumbers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows a published post's main numbers and the way to its analytics", async () => {
    mockApi({ [`GET ${url}`]: () => ok(post()) });
    await numbers();
    const box = screen.getByRole("region", { name: "How it is doing" });
    expect(box).toHaveAttribute("aria-busy", "true");
    expect(await screen.findByText("1.2K")).toBeInTheDocument();
    expect(screen.getByText("8.5%")).toBeInTheDocument();
    expect(box).toHaveAttribute("aria-busy", "false");
    expect(screen.getByRole("link", { name: "See its analytics" })).toHaveAttribute("href", "/w/w1/analytics/posts/cp1");
  });

  it("says its numbers have not been read yet, or did not load", async () => {
    mockApi({ [`GET ${url}`]: () => apiError(404, "not_found") });
    const first = await numbers();
    expect(await screen.findByText(/Its numbers have not been read yet/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    first.unmount();
    mockApi({ [`GET ${url}`]: () => apiError(403, "forbidden") });
    await numbers();
    expect(await screen.findByText("Its numbers did not load.")).toBeInTheDocument();
  });

  it("shows nothing when publishing is off: the calendar works without it", async () => {
    mockApi({ [`GET ${url}`]: () => apiError(403, "social_closed") });
    const { container } = await numbers();
    await vi.waitFor(() => expect(container.querySelector("section")).toBeNull());
  });
});
