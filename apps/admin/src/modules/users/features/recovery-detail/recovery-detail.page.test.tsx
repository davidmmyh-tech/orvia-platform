import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { accountDetail, recoveryRequest } from "../../shared/test-data";
import { RecoveryDetailPage } from "./recovery-detail.page";

describe("RecoveryDetailPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows every answer as written, \"I don't remember\" included, with no actions for editors", async () => {
    mockApi({ "GET /v1/admin/recovery-requests/r1": () => ok(recoveryRequest) });
    renderWithApp(<RecoveryDetailPage requestId="r1" />);
    expect(await screen.findByRole("heading", { name: "Recovery request from Test Owner" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Business or workspace name" }).closest("tr")).toHaveTextContent("Test Business 1");
    expect(screen.getByRole("rowheader", { name: "Last invoice number" }).closest("tr")).toHaveTextContent("Doesn't remember");
    expect(screen.getByText("Not linked to an account yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the linked account beside the answers, and when approval opens", async () => {
    mockApi({
      "GET /v1/admin/recovery-requests/r1": () =>
        ok({ ...recoveryRequest, status: "linked", accountId: "a1", linkedAt: "2026-01-07T10:00:00.000Z", approvableAt: "2999-01-01T10:00:00.000Z", linkedBy: "Test Admin", linkedThisWeek: 1, account: accountDetail }),
    });
    renderWithApp(<RecoveryDetailPage requestId="r1" actions={() => <button type="button">Approve</button>} />);
    expect(await screen.findByText("Linked by Test Admin")).toBeInTheDocument();
    expect(screen.getByText(/Approval opens/)).toHaveTextContent("1 of 3 links");
    expect(screen.getByText("member-1@example.test")).toBeInTheDocument();
    expect(screen.getByText("Emails stopped")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
  });
});
