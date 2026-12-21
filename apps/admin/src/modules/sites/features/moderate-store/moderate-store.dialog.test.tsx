import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { AdminStore } from "../../shared/sites.service";
import { ModerateStoreDialog } from "./moderate-store.dialog";

const SUSPENSION = "/v1/admin/stores/s1/suspension";
const TAKE_BACK = "/v1/admin/stores/s1/address/take-back";

const store = (extra: Partial<AdminStore> = {}): AdminStore => ({
  id: "s1",
  slug: "test-store-1",
  url: null,
  accountId: "a1",
  workspaceId: "w1",
  workspaceName: "Test Business 1",
  ownerEmail: "owner-1@example.test",
  state: "suspended",
  setUpAt: "2026-01-02T10:00:00.000Z",
  publishedAt: "2026-01-03T10:00:00.000Z",
  suspendedAt: "2026-01-04T10:00:00.000Z",
  ownDomain: null, openReports: 0,
  ...extra,
});

describe("ModerateStoreDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("suspends a store with a reason, and says the owner was emailed", async () => {
    const requests = mockApi({ [`PUT ${SUSPENSION}`]: () => ok(store()) });
    renderWithApp(<ModerateStoreDialog storeId="s1" slug="test-store-1" action="suspend" />);
    fireEvent.click(screen.getByRole("button", { name: "Suspend: test-store-1" }));
    const dialog = await screen.findByRole("dialog", { name: "Suspend test-store-1?" });
    expect(within(dialog).getByText(/Nothing is deleted/)).toBeInTheDocument();

    // No reason: nothing is sent, and the field says why.
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend" }));
    expect(await within(dialog).findByText("Say why, in at least 3 characters.")).toBeInTheDocument();
    expect(requests).toHaveLength(0);

    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Sells what it may not" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent("Suspended. The owner has been emailed.");
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({ suspended: true, reason: "Sells what it may not" });

    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("lifts a suspension", async () => {
    const requests = mockApi({ [`PUT ${SUSPENSION}`]: () => ok(store({ state: "published", suspendedAt: null })) });
    renderWithApp(<ModerateStoreDialog storeId="s1" slug="test-store-1" action="restore" />);
    fireEvent.click(screen.getByRole("button", { name: "Lift suspension: test-store-1" }));
    const dialog = await screen.findByRole("dialog", { name: "Lift the suspension of test-store-1?" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "The owner removed the products" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lift suspension" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent("The suspension is lifted.");
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({ suspended: false, reason: "The owner removed the products" });
  });

  it("takes an address back, and shows the address the store has now", async () => {
    const requests = mockApi({ [`POST ${TAKE_BACK}`]: () => ok(store({ slug: "store-abc123", state: "draft", publishedAt: null, suspendedAt: null })) });
    renderWithApp(<ModerateStoreDialog storeId="s1" slug="test-store-1" action="take-back" />);
    fireEvent.click(screen.getByRole("button", { name: "Take address back: test-store-1" }));
    const dialog = await screen.findByRole("dialog", { name: "Take the address test-store-1 back?" });
    expect(within(dialog).getByText(/blocked for everyone with no time limit/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Imitates a known name" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Take address back" }));
    const status = await within(dialog).findByRole("status");
    expect(status).toHaveTextContent("The address is blocked. The owner has been emailed.");
    expect(status).toHaveTextContent("The store is now at store-abc123.");
    expect(await requests.find((request) => request.method === "POST")!.json()).toEqual({ reason: "Imitates a known name" });
  });

  it("keeps the dialog and the reason when the API refuses", async () => {
    mockApi({ [`PUT ${SUSPENSION}`]: () => apiError(404, "not_found") });
    renderWithApp(<ModerateStoreDialog storeId="s1" slug="test-store-1" action="suspend" />);
    fireEvent.click(screen.getByRole("button", { name: "Suspend: test-store-1" }));
    const dialog = await screen.findByRole("dialog", { name: "Suspend test-store-1?" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Sells what it may not" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(within(dialog).getByRole("alert")).toBeInTheDocument());
    expect(within(dialog).getByLabelText("Reason")).toHaveValue("Sells what it may not");
  });
});
