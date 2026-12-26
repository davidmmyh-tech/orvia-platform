import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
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
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  /** A line bought inside a period (billing/renewing-lines.md): no package, one slot charged for the days left. */
  const lineReceipt = {
    ...receipt,
    amount: 9_950,
    packageName: null,
    period: null,
    periodStartsAt: null,
    periodEndsAt: null,
    lines: [
      { feature: "workspaces", amount: 9_950, monthlyPrice: 19_900, days: 15, workspaceName: null },
    ],
  };

  it("says what a line's payment paid for: the slot and the days", async () => {
    mockApi({ "GET /v1/accounts/a1/payments/p1": () => ok(lineReceipt) });
    await renderWithRouter(<ReceiptPage accountId="a1" paymentId="p1" refund={refundSlot} />, path);
    expect(await screen.findByText("Extra workspace, days paid: 15")).toBeInTheDocument();
  });

  it("lists a plan's payment part by part, the credit blocks as one line", async () => {
    const block = { feature: "aiCredits", amount: 4_900, monthlyPrice: 4_900, credits: 500, days: null, workspaceName: null };
    const lines = [
      { ...block, feature: null, amount: 34_900, monthlyPrice: null, credits: null },
      { ...block, feature: "workspaces", amount: 9_900, credits: null, workspaceName: "Second shop" },
      block,
      block,
    ];
    mockApi({ "GET /v1/accounts/a1/payments/p1": () => ok({ ...receipt, amount: 54_600, lines }) });
    await renderWithRouter(<ReceiptPage accountId="a1" paymentId="p1" refund={refundSlot} />, path);
    expect(await screen.findByText(/^EGP\s546$/)).toBeInTheDocument();
    const amount = (label: string | RegExp) => screen.getByText(label, { selector: "dt" }).nextElementSibling;
    expect(amount("Your plan")).toHaveTextContent("EGP 349");
    expect(amount(/^Extra workspace/)).toHaveTextContent("EGP 99");
    expect(amount("Extra monthly credits: 1,000")).toHaveTextContent("EGP 98");
  });

  it("says it in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "GET /v1/accounts/a1/payments/p1": () => ok(lineReceipt) });
    await renderWithRouter(<ReceiptPage accountId="a1" paymentId="p1" refund={refundSlot} />, path);
    expect(await screen.findByText(/مساحة عمل زيادة، الأيام المدفوعة/)).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });

  it("shows the receipt with the VAT note and the test label, and offers a refund", async () => {
    mockApi({ "GET /v1/accounts/a1/payments/p1": () => ok(receipt) });
    await renderWithRouter(<ReceiptPage accountId="a1" paymentId="p1" refund={refundSlot} />, path);
    expect(await screen.findByRole("heading", { name: "Receipt 2026-000001" })).toBeInTheDocument();
    expect(screen.getByText("Prices include VAT.")).toBeInTheDocument();
    expect(screen.getByText("Test")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refund slot" })).toBeInTheDocument();
  });

  it("offers no refund once one was asked for, and says where it stands", async () => {
    mockApi({
      "GET /v1/accounts/a1/payments/p1": () =>
        ok({
          ...receipt,
          refundRequest: { id: "r1", status: "requested", createdAt: "2026-01-10T12:00:00.000Z" },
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
        }),
    });
    await renderWithRouter(<ReceiptPage accountId="a1" paymentId="p1" refund={refundSlot} />, path);
    expect(
      await screen.findByText("This payment didn't go through. Nothing was charged."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund slot" })).not.toBeInTheDocument();
  });

  it("waits for a pending payment, offers its payment page, and shows the receipt once confirmed", async () => {
    let reads = 0;
    mockApi({
      "GET /v1/accounts/a1/payments/p1": () => {
        reads += 1;
        return ok(
          reads === 1
            ? { ...receipt, status: "pending", receiptNumber: null, settledAt: null, checkoutUrl: "https://pay.example.test/c/1" }
            : receipt,
        );
      },
    });
    await renderWithRouter(<ReceiptPage accountId="a1" paymentId="p1" refund={refundSlot} />, path);
    expect(
      await screen.findByText("We're waiting for this payment to be confirmed. This page updates by itself."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue paying" })).toHaveAttribute("href", "https://pay.example.test/c/1");
    expect(await screen.findByRole("heading", { name: `Receipt ${receipt.receiptNumber}` }, { timeout: 7_000 })).toBeInTheDocument();
    expect(screen.queryByText(/waiting for this payment/)).not.toBeInTheDocument();
  }, 10_000);
});
