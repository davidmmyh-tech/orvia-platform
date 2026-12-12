import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { accountDetail } from "../../shared/test-data";
import { LiftSuspensionDialog, SuspendAccountDialog } from "./suspend-account.dialog";

describe("SuspendAccountDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the reason and the message, an empty message as none", async () => {
    const requests = mockApi({
      "PUT /v1/admin/customer-accounts/a1/suspension": () => ({ status: 204 }),
      "GET /v1/admin/customer-accounts/a1": () => ok(accountDetail),
    });
    renderWithApp(<SuspendAccountDialog accountId="a1" />);
    fireEvent.click(screen.getByRole("button", { name: "Suspend account" }));
    fireEvent.click(screen.getByRole("button", { name: "Suspend" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Suspended.");
    const put = requests.find((r) => r.method === "PUT")!;
    expect(await put.json()).toEqual({ reason: "payment_issue", message: null });
  });

  it("keeps the message as written, trimmed", async () => {
    const requests = mockApi({ "PUT /v1/admin/customer-accounts/a1/suspension": () => ({ status: 204 }) });
    renderWithApp(<SuspendAccountDialog accountId="a1" />);
    fireEvent.click(screen.getByRole("button", { name: "Suspend account" }));
    fireEvent.change(screen.getByLabelText("Message to the customer (optional)"), { target: { value: "  Contact support.  " } });
    fireEvent.click(screen.getByRole("button", { name: "Suspend" }));
    await screen.findByRole("status");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ reason: "payment_issue", message: "Contact support." });
  });

  it("shows the API's refusal", async () => {
    mockApi({ "PUT /v1/admin/customer-accounts/a1/suspension": () => apiError(409, "conflict") });
    renderWithApp(<SuspendAccountDialog accountId="a1" />);
    fireEvent.click(screen.getByRole("button", { name: "Suspend account" }));
    fireEvent.click(screen.getByRole("button", { name: "Suspend" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("LiftSuspensionDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lifts after a confirmation", async () => {
    const requests = mockApi({ "DELETE /v1/admin/customer-accounts/a1/suspension": () => ({ status: 204 }) });
    renderWithApp(<LiftSuspensionDialog accountId="a1" />);
    fireEvent.click(screen.getByRole("button", { name: "Lift suspension" }));
    expect(requests.filter((r) => r.method === "DELETE")).toHaveLength(0);
    fireEvent.click(screen.getAllByRole("button", { name: "Lift suspension" }).at(-1)!);
    expect(await screen.findByRole("status")).toHaveTextContent("Lifted.");
  });
});
