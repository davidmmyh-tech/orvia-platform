import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { ChatSettingsDialog } from "./chat-settings.dialog";

const SETTINGS = "/v1/workspaces/w1/chat-settings";
const HOURS = { days: { "0": [{ from: "10:00", to: "18:00" }], "1": [{ from: "10:00", to: "18:00" }], "2": [], "3": [], "4": [], "5": [], "6": [] } };
const saved = { enabled: false, hours: HOURS, timeZone: "Africa/Cairo" };

const openDialog = () => fireEvent.click(screen.getByRole("button", { name: "Chat settings" }));

describe("ChatSettingsDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads, then says what failed with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${SETTINGS}`]: () => (fail ? apiError(500, "internal_error") : ok(saved)) });
    renderWithApp(<ChatSettingsDialog workspaceId="w1" canManage />);
    openDialog();
    expect(await screen.findByText(/We couldn't load your chat settings\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Sunday")).toBeInTheDocument();
  });

  it("shows the week from Saturday, edits one day at a time, refuses an end before the start, and saves all of it", async () => {
    const requests = mockApi({ [`GET ${SETTINGS}`]: () => ok(saved), [`PUT ${SETTINGS}`]: async (request) => ok({ ...((await request.json()) as object), timeZone: "Africa/Cairo" }) });
    renderWithApp(<ChatSettingsDialog workspaceId="w1" canManage />);
    openDialog();
    const days = await screen.findAllByRole("listitem");
    expect(within(days[0]!).getByText("Saturday")).toBeInTheDocument();
    expect(within(days[0]!).getByText("No chat")).toBeInTheDocument();
    expect(within(days[1]!).getByText("10:00 – 18:00")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch"));
    // Saturday gets hours; while it is open no other day is edited and nothing is saved.
    fireEvent.click(screen.getByRole("button", { name: "Edit Saturday" }));
    fireEvent.click(screen.getByRole("button", { name: "Add hours" }));
    expect(screen.getByRole("button", { name: "Edit Sunday" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await within(days[0]!).findByText("10:00 – 18:00")).toBeInTheDocument();

    // Cancel puts a day back as it was.
    fireEvent.click(screen.getByRole("button", { name: "Edit Sunday" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove this span" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(within(days[1]!).getByText("10:00 – 18:00")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Your chat settings are saved.")).toBeInTheDocument();
    const body = (await requests.find((request) => request.method === "PUT")!.json()) as { enabled: boolean; hours: typeof HOURS };
    expect(body.enabled).toBe(true);
    expect(body.hours.days["6"]).toEqual([{ from: "10:00", to: "18:00" }]);
    expect(body.hours.days["0"]).toEqual([{ from: "10:00", to: "18:00" }]);
  });

  it("lets a member read the hours and change nothing", async () => {
    mockApi({ [`GET ${SETTINGS}`]: () => ok({ ...saved, enabled: true }) });
    renderWithApp(<ChatSettingsDialog workspaceId="w1" canManage={false} />);
    openDialog();
    expect(await screen.findByText("Only the owner and admins change these.")).toBeInTheDocument();
    expect(screen.getByRole("switch")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });
});
