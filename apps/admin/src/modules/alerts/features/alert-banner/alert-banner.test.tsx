import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { AlertBanner } from "./alert-banner";

const cap = { id: "00000000-0000-4000-8000-000000000001", kind: "ai_daily_cap_reached", detail: { spentMicroUsd: 20_400_000, capMicroUsd: 20_000_000 }, raisedAt: "2026-01-05T09:00:00.000Z", emailed: true };
const low = { id: "00000000-0000-4000-8000-000000000002", kind: "ai_balance_low", detail: { balanceMicroUsd: 4_000_000, thresholdMicroUsd: 5_000_000 }, raisedAt: "2026-01-05T08:00:00.000Z", emailed: false };
const DISMISS = "POST /v1/admin/alerts/00000000-0000-4000-8000-000000000001/dismiss";

describe("AlertBanner", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows nothing when there is no alert", async () => {
    const requests = mockApi({ "GET /v1/admin/alerts": () => ok({ alerts: [] }) });
    renderWithApp(<AlertBanner />);
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(screen.queryByRole("region", { name: "Alerts" })).not.toBeInTheDocument();
  });

  it("shows each open alert with what happened, and whether it was emailed", async () => {
    mockApi({ "GET /v1/admin/alerts": () => ok({ alerts: [cap, low] }) });
    renderWithApp(<AlertBanner />);
    expect(await screen.findByText(/The daily AI cap was reached: \$20\.40 of \$20\.00/)).toBeInTheDocument();
    expect(screen.getByText(/The AI provider balance is low: \$4\.00/)).toBeInTheDocument();
    expect(screen.getAllByText(/emailed/)).toHaveLength(1);
  });

  it("dismisses an alert at once", async () => {
    let open = [cap, low];
    const requests = mockApi({
      "GET /v1/admin/alerts": () => ok({ alerts: open }),
      [DISMISS]: () => {
        open = [low];
        return { status: 204 };
      },
    });
    renderWithApp(<AlertBanner />);
    fireEvent.click(await screen.findByRole("button", { name: /^Dismiss: The daily AI cap/ }));
    await waitFor(() => expect(screen.queryByText(/The daily AI cap was reached/)).not.toBeInTheDocument());
    expect(screen.getByText(/The AI provider balance is low/)).toBeInTheDocument();
    await waitFor(() => expect(requests.filter((r) => r.method === "POST")).toHaveLength(1));
  });

  it("puts the alert back and says why when the API refuses", async () => {
    mockApi({ "GET /v1/admin/alerts": () => ok({ alerts: [cap] }), [DISMISS]: () => apiError(403, "forbidden") });
    renderWithApp(<AlertBanner />);
    fireEvent.click(await screen.findByRole("button", { name: /^Dismiss/ }));
    expect(await screen.findByText(/The daily AI cap was reached/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("alert").length).toBeGreaterThan(1));
  });
});
