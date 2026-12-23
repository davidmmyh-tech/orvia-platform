import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { SupportHoursPage } from "./support-hours.page";

const HOURS = { hours: { days: { "0": [{ from: "10:00", to: "18:00" }], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } }, timeZone: "Africa/Cairo" };

describe("SupportHoursPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lets an admin give a day hours, one day at a time, and saves the week", async () => {
    const requests = mockApi({ "GET /v1/admin/support/hours": () => ok(HOURS), "PUT /v1/admin/support/hours": async (request) => ok({ ...HOURS, hours: ((await request.json()) as { hours: object }).hours }) });
    renderWithApp(<SupportHoursPage canEdit backLink={null} />);
    expect(await screen.findByText("10:00 – 18:00")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save hours" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Edit Saturday" }));
    fireEvent.click(screen.getByRole("button", { name: "Add hours" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getAllByText("10:00 – 18:00")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Save hours" }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    const put = requests.find((r) => r.method === "PUT")!;
    expect(((await put.json()) as { hours: { days: Record<string, unknown> } }).hours.days["6"]).toEqual([{ from: "10:00", to: "18:00" }]);
  });

  it("shows support staff the hours with nothing to change, and says what failed", async () => {
    let fail = true;
    mockApi({ "GET /v1/admin/support/hours": () => (fail ? apiError(500, "internal_error") : ok(HOURS)) });
    renderWithApp(<SupportHoursPage canEdit={false} backLink={null} />);
    expect(await screen.findByText(/The hours could not be read\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("10:00 – 18:00")).toBeInTheDocument();
    expect(screen.getByText("Only staff admins change these.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save hours" })).not.toBeInTheDocument();
  });
});
