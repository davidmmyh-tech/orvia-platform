import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, renderWithApp } from "@/test/render";
import { DeleteAccountDialog } from "./delete-account.dialog";

const open = (onDeleted = vi.fn()) => {
  renderWithApp(<DeleteAccountDialog accountId="a1" onDeleted={onDeleted} />);
  fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
  return onDeleted;
};

describe("DeleteAccountDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("deletes nothing until the word is typed", async () => {
    const requests = mockApi({ "DELETE /v1/admin/customer-accounts/a1": () => ({ status: 204 }) });
    const onDeleted = open();
    fireEvent.click(screen.getByRole("button", { name: "Delete for good" }));
    expect(await screen.findByText("Type delete to confirm.")).toBeInTheDocument();
    expect(requests).toHaveLength(0);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("deletes the account and leaves its page", async () => {
    const requests = mockApi({ "DELETE /v1/admin/customer-accounts/a1": () => ({ status: 204 }) });
    const onDeleted = open();
    fireEvent.change(screen.getByLabelText("Type delete to confirm"), { target: { value: " Delete " } });
    fireEvent.click(screen.getByRole("button", { name: "Delete for good" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(requests.some((r) => r.method === "DELETE")).toBe(true);
  });

  it("shows the API's refusal and stays", async () => {
    mockApi({ "DELETE /v1/admin/customer-accounts/a1": () => apiError(404, "not_found") });
    const onDeleted = open();
    fireEvent.change(screen.getByLabelText("Type delete to confirm"), { target: { value: "delete" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete for good" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
