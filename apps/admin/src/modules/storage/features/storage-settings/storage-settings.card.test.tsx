import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { StorageSettingsCard } from "./storage-settings.card";

const settings = (extra: object = {}) => ({ baseStorageMb: 100, madeFileKeepDays: 4, revision: 0, updatedAt: null, ...extra });
const stat = (label: string) => screen.getByText(label).closest("div")!.parentElement!;

describe("StorageSettingsCard", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows both settings, and saves a change with the revision it read", async () => {
    let current = settings();
    let sent: unknown;
    mockApi({
      "GET /v1/admin/storage/settings": () => ok(current),
      "PUT /v1/admin/storage/settings": async (request) => {
        sent = await request.json();
        current = settings({ ...(sent as object), revision: 1 });
        return ok(current);
      },
    });
    renderWithApp(<StorageSettingsCard />);
    expect(await screen.findByText("Base storage")).toBeInTheDocument();
    expect(within(stat("Base storage")).getByText("100 MB")).toBeInTheDocument();
    expect(within(stat("Unsaved made files are kept")).getByText("4 days")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Change settings" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Base storage (MB)"), { target: { value: "250" } });
    fireEvent.change(within(dialog).getByLabelText("Days an unsaved made file is kept"), { target: { value: "1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sent).toEqual({ baseStorageMb: 250, madeFileKeepDays: 1, revision: 0 });
    expect(within(stat("Base storage")).getByText("250 MB")).toBeInTheDocument();
    expect(within(stat("Unsaved made files are kept")).getByText("1 day")).toBeInTheDocument();
  });

  it("refuses numbers out of range before sending, and shows a save that was refused", async () => {
    const requests = mockApi({
      "GET /v1/admin/storage/settings": () => ok(settings({ revision: 3 })),
      "PUT /v1/admin/storage/settings": () => apiError(409, "conflict"),
    });
    renderWithApp(<StorageSettingsCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Change settings" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Days an unsaved made file is kept"), { target: { value: "0" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Set a whole number of days from 1 to 365.")).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "PUT")).toHaveLength(0);

    fireEvent.change(within(dialog).getByLabelText("Days an unsaved made file is kept"), { target: { value: "7" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
