import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { accountSummary, recoveryRequest } from "../../shared/test-data";
import { ApproveRecoveryDialog, LinkRecoveryDialog, RejectRecoveryDialog } from "./review-recovery.dialogs";

describe("recovery review dialogs", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("links to an account found by search", async () => {
    const requests = mockApi({
      "GET /v1/admin/customer-accounts": () => ok({ items: [accountSummary], nextCursor: null }),
      "PUT /v1/admin/recovery-requests/r1/account": () => ({ status: 204 }),
    });
    renderWithApp(<LinkRecoveryDialog request={recoveryRequest} />);
    fireEvent.click(screen.getByRole("button", { name: "Link to an account" }));
    fireEvent.change(screen.getByLabelText("Account"), { target: { value: "owner-1@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: "Link" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Linked.");
    expect(new URL(requests.find((r) => r.method === "GET")!.url).searchParams.get("q")).toBe("owner-1@example.test");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ accountId: "a1" });
  });

  it("approves only with a note, and shows the cooldown refusal", async () => {
    const requests = mockApi({ "POST /v1/admin/recovery-requests/r1/approve": () => apiError(409, "recovery_cooldown") });
    renderWithApp(<ApproveRecoveryDialog request={{ ...recoveryRequest, status: "linked" }} ownerName="Test Owner" />);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    fireEvent.click(screen.getByRole("button", { name: "Approve recovery" }));
    expect(await screen.findByText("Fill this in.")).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Why you're convinced"), { target: { value: "Answers match" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve recovery" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ note: "Answers match" });
  });

  it("rejects with a reason and an optional note", async () => {
    const requests = mockApi({ "POST /v1/admin/recovery-requests/r1/reject": () => ({ status: 204 }) });
    renderWithApp(<RejectRecoveryDialog request={recoveryRequest} />);
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    fireEvent.click(screen.getByRole("button", { name: "Reject request" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Rejected.");
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ reason: "not_convinced", note: null });
  });
});
