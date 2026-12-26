import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithApp } from "@/test/render";
import { OnlinePaymentPage } from "./online-payment.page";

const open = () => renderWithApp(<OnlinePaymentPage ordersLink={(label) => <a href="/orders">{label}</a>} />);

describe("OnlinePaymentPage", () => {
  afterEach(() => window.localStorage.clear());

  it("says it is coming, whose account the money goes to, how shoppers pay today, and offers nothing to connect", () => {
    open();
    expect(screen.getByRole("heading", { name: "Online payment" })).toBeInTheDocument();
    expect(screen.getByText("Soon")).toBeInTheDocument();
    expect(screen.getByText("The money goes to you")).toBeInTheDocument();
    expect(screen.getByText(/No payment account can be connected yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your orders" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("works in Arabic", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    open();
    expect(screen.getByRole("heading", { name: "الدفع أونلاين" })).toBeInTheDocument();
    expect(screen.getByText("قريب")).toBeInTheDocument();
  });
});
