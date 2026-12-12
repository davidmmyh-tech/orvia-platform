import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { refundRequest } from "../../shared/test-data";
import { RefundDetailPage } from "./refund-detail.page";

const link = (_: string, children: React.ReactNode) => <span>{children}</span>;

describe("RefundDetailPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the request with how much of the period was used, and approves an amount typed in pounds", async () => {
    let decided = false;
    const requests = mockApi({
      "GET /v1/admin/refund-requests/r1": () => ok(decided ? { ...refundRequest, status: "refunded", amount: 20_000, refundable: 14_900, subscriptionStatus: "canceled", decidedAt: "2026-01-11T09:00:00.000Z", decidedBy: "Test Admin" } : refundRequest),
      "POST /v1/admin/refund-requests/r1/approve": () => {
        decided = true;
        return ok(refundRequest);
      },
    });
    renderWithApp(<RefundDetailPage requestId="r1" accountLink={link} />);
    expect(await screen.findByText("We stopped using it.")).toBeInTheDocument();
    expect(screen.getByText(/16% used/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Approve refund" }));
    expect(screen.getByLabelText("Amount (EGP)")).toHaveValue("349");
    fireEvent.change(screen.getByLabelText("Amount (EGP)"), { target: { value: "349.01" } });
    fireEvent.click(screen.getByRole("button", { name: "Refund" }));
    expect(await screen.findByText("Check this field.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Amount (EGP)"), { target: { value: "200" } });
    fireEvent.click(screen.getByRole("button", { name: "Refund" }));
    expect(await screen.findByText("Refunded", { selector: "dt" })).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ amount: 20_000 });
    expect(screen.queryByRole("button", { name: "Approve refund" })).not.toBeInTheDocument();
  });

  it("refuses with a staff reason, and shows a request someone else already decided", async () => {
    const requests = mockApi({
      "GET /v1/admin/refund-requests/r1": () => ok(refundRequest),
      "POST /v1/admin/refund-requests/r1/refuse": () => apiError(409, "conflict"),
    });
    renderWithApp(<RefundDetailPage requestId="r1" accountLink={link} />);
    fireEvent.click(await screen.findByRole("button", { name: "Refuse" }));
    fireEvent.change(screen.getByLabelText("Reason (staff only)"), { target: { value: "The period was fully used." } });
    fireEvent.click(screen.getAllByRole("button", { name: "Refuse" }).at(-1)!);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({ reason: "The period was fully used." });
  });
});
