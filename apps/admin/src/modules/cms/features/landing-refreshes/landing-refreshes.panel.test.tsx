import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LandingRefresh } from "../../shared/cms.service";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { LandingRefreshesPanel } from "./landing-refreshes.panel";

const refresh = (overrides: Partial<LandingRefresh>): LandingRefresh => ({
  id: "d-1",
  status: "succeeded",
  attempts: 1,
  errorCode: null,
  requestedAt: "2026-01-05T09:00:00.000Z",
  requestedByName: "Test Editor",
  finishedAt: "2026-01-05T09:00:05.000Z",
  ...overrides,
});

describe("LandingRefreshesPanel", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("shows each refresh's result and retries a failed one", async () => {
    let list = [refresh({ id: "d-2", status: "failed", attempts: 5, errorCode: "hook_status_503" }), refresh({ id: "d-1", status: "skipped" })];
    const requests = mockApi({
      "GET /v1/admin/content/refreshes": () => ok(list),
      "POST /v1/admin/content/refreshes/d-2/retry": () => {
        list = [refresh({ id: "d-2", status: "queued", attempts: 0 }), list[1]!];
        return ok(list[0]);
      },
    });
    renderWithApp(<LandingRefreshesPanel />);

    const failed = (await screen.findByText("Failed")).closest("tr")!;
    expect(within(failed).getByText("The landing answered 503.")).toBeInTheDocument();
    expect(screen.getByText("No landing address is set on this server.")).toBeInTheDocument();

    fireEvent.click(within(failed).getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Queued")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Retry" })).toBeNull());
    expect(requests.some((request) => request.method === "POST")).toBe(true);
  });

});
