import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { VersionHistoryPanel } from "./version-history.panel";

const versions = [
  { version: 3, publishedAt: "2026-01-05T09:00:00.000Z", publishedByName: "Test Editor", rolledBackFrom: 1, live: true },
  { version: 2, publishedAt: "2026-01-04T09:00:00.000Z", publishedByName: "Test Editor", rolledBackFrom: null, live: false },
  { version: 1, publishedAt: "2026-01-03T09:00:00.000Z", publishedByName: null, rolledBackFrom: null, live: false },
];

describe("VersionHistoryPanel", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("marks the live version and publishes an older one again after confirming", async () => {
    const requests = mockApi({
      "GET /v1/admin/content/entries/contact/versions": () => ok(versions),
      "POST /v1/admin/content/entries/contact/versions/2/rollback": () => ok({ entry: {}, refresh: {} }, 201),
      "GET /v1/admin/content/entries": () => ok([]),
      "GET /v1/admin/content/refreshes": () => ok([]),
    });
    renderWithApp(<VersionHistoryPanel entryKey="contact" />);

    const live = (await screen.findByText("Version 3")).closest("li")!;
    expect(within(live).getByText("Live")).toBeInTheDocument();
    expect(within(live).getByText("Copy of version 1")).toBeInTheDocument();
    expect(within(live).queryByRole("button")).toBeNull();

    fireEvent.click(within(screen.getByText("Version 2").closest("li")!).getByRole("button", { name: "Publish again" }));
    expect(screen.getByRole("dialog", { name: "Publish version 2 again?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Publish version 2" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(requests.some((request) => request.method === "POST" && request.url.endsWith("/versions/2/rollback"))).toBe(true);
  });

  it("keeps the dialog open with the reason when the API refuses", async () => {
    mockApi({
      "GET /v1/admin/content/entries/contact/versions": () => ok(versions),
      "POST /v1/admin/content/entries/contact/versions/2/rollback": () => apiError(409, "content_no_changes"),
    });
    renderWithApp(<VersionHistoryPanel entryKey="contact" />);

    fireEvent.click(within((await screen.findByText("Version 2")).closest("li")!).getByRole("button", { name: "Publish again" }));
    fireEvent.click(screen.getByRole("button", { name: "Publish version 2" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That's already live. There's nothing new to publish.");
  });
});
