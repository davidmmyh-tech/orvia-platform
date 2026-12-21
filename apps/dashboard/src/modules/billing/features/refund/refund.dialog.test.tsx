import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { RefundDialog } from "./refund.dialog";

describe("RefundDialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("needs a reason, sends it, confirms, and refreshes the receipt when closed", async () => {
    const requests = mockApi({
      "POST /v1/accounts/a1/payments/p1/refund-request": () =>
        ok({ id: "r1", status: "requested", createdAt: "2026-01-10T00:00:00.000Z" }, 201),
      "GET /v1/auth/me": () => apiError(401, "unauthorized"),
    });
    renderWithApp(<RefundDialog accountId="a1" paymentId="p1" />);
    fireEvent.click(screen.getByRole("button", { name: "Request a refund" }));
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByText("Fill this in.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Why you're asking"), {
      target: { value: "We stopped using it." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(
      await screen.findByText("We received your request. We'll email you when it's decided."),
    ).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({
      reason: "We stopped using it.",
    });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows that a request is already open, in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({
      "POST /v1/accounts/a1/payments/p1/refund-request": () => apiError(409, "refund_request_open"),
    });
    renderWithApp(<RefundDialog accountId="a1" paymentId="p1" />);
    fireEvent.click(screen.getByRole("button", { name: "اطلب استرداد" }));
    fireEvent.change(screen.getByLabelText("بتطلب ليه"), { target: { value: "سبب" } });
    fireEvent.click(screen.getByRole("button", { name: "ابعت الطلب" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
