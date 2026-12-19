import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { ExportButton } from "./export-button";

const EXPORTS = "/v1/accounts/a1/exports";
const made = (extra: object = {}) => ({
  id: "e1",
  status: "queued",
  createdAt: "2026-01-05T09:00:00.000Z",
  expiresAt: null,
  sizeBytes: null,
  ...extra,
});
const ready = made({ status: "ready", expiresAt: "2026-01-12T09:00:00.000Z", sizeBytes: 3 * 1024 * 1024 });

describe("ExportButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it("asks for the export, says it is being prepared, then offers the download", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let current: object | null = null;
    const requests = mockApi({
      [`GET ${EXPORTS}/latest`]: () => ok({ export: current }),
      [`POST ${EXPORTS}`]: () => {
        current = made();
        return ok(current);
      },
    });
    renderWithApp(<ExportButton accountId="a1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Export data" }));

    expect(await screen.findByRole("status")).toHaveTextContent("We're preparing your export.");
    // Nothing to press while it is prepared.
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    const asked = () => requests.filter((request) => request.method === "GET").length;
    const before = asked();

    // The worker finished: the next look finds it.
    current = ready;
    await vi.advanceTimersByTimeAsync(3_100);
    const link = await screen.findByRole("link", { name: "Download (3 MB)" });
    expect(link).toHaveAttribute("href", expect.stringMatching(/\/v1\/accounts\/a1\/exports\/e1\/file$/));
    expect(screen.getByRole("status")).toHaveTextContent("You can download it until January 12, 2026.");
    expect(screen.getByRole("button", { name: "Prepare a new export" })).toBeInTheDocument();
    expect(asked()).toBeGreaterThan(before);

    // Ready: the page stops asking.
    const settled = asked();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(asked()).toBe(settled);
  });

  it("shows an export that is already there when the page opens", async () => {
    mockApi({ [`GET ${EXPORTS}/latest`]: () => ok({ export: made({ status: "building" }) }) });
    renderWithApp(<ExportButton accountId="a1" />);
    expect(await screen.findByRole("status")).toHaveTextContent("We're preparing your export.");
  });

  it("says when the export failed, and when asking for one failed", async () => {
    mockApi({
      [`GET ${EXPORTS}/latest`]: () => ok({ export: made({ status: "failed" }) }),
      [`POST ${EXPORTS}`]: () => apiError(503, "service_unavailable"),
    });
    renderWithApp(<ExportButton accountId="a1" />);
    expect(await screen.findByText("We couldn't prepare your export. Try again.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Export data" }));
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${EXPORTS}/latest`]: () => ok({ export: ready }) });
    renderWithApp(<ExportButton accountId="a1" />);
    expect(await screen.findByRole("link", { name: /^تنزيل/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "تجهيز تصدير جديد" })).toBeInTheDocument();
  });
});
