import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { payment } from "../../shared/billing.fixtures";
import { ReceiptPage } from "./receipt.page";

const path = "/accounts/a1/billing/payments/p1";
const receipt = {
  ...payment,
  vatNote: { en: "Prices include VAT.", ar: "الأسعار شاملة الضريبة." },
};
const refundSlot = <button type="button">Refund slot</button>;

describe("ReceiptPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the receipt with the VAT note, the card and the test label, and offers a refund", async () => {
    mockApi({ "GET /v1/accounts/a1/payments/p1": () => ok(receipt) });
    await renderWithRouter(<ReceiptPage accountId="a1" paymentId="p1" refund={refundSlot} />, path);
    expect(await screen.findByRole("heading", { name: "Receipt 2026-000001" })).toBeInTheDocument();
    expect(screen.getByText("Prices include VAT.")).toBeInTheDocument();
    expect(screen.getByText("Paid with test ending 4242")).toBeInTheDocument();
    expect(screen.getByText("Test")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refund slot" })).toBeInTheDocument();
  });

  it("offers no refund once one was asked for, and says where it stands", async () => {
    mockApi({
      "GET /v1/accounts/a1/payments/p1": () =>
        ok({
          ...receipt,
          refundRequest: { id: "r1", status: "requested", createdAt: "2026-01-10T00:00:00.000Z" },
        }),
    });
    await renderWithRouter(<ReceiptPage accountId="a1" paymentId="p1" refund={refundSlot} />, path);
    expect(
      await screen.findByText(
        "Refund requested on January 10, 2026. We'll email you when it's decided.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund slot" })).not.toBeInTheDocument();
  });

  it("offers no refund on a failed payment, and says nothing was charged", async () => {
    mockApi({
      "GET /v1/accounts/a1/payments/p1": () =>
        ok({
          ...receipt,
          status: "failed",
          receiptNumber: null,
          failureCode: "card_declined",
          card: null,
        }),
    });
    await renderWithRouter(<ReceiptPage accountId="a1" paymentId="p1" refund={refundSlot} />, path);
    expect(
      await screen.findByText("This payment didn't go through. Nothing was charged."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund slot" })).not.toBeInTheDocument();
  });
});
