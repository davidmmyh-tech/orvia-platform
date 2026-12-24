import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithApp } from "@/test/render";
import { CouriersPage } from "./couriers.page";

const open = () => renderWithApp(<CouriersPage shippingLink={(label) => <a href="/shipping">{label}</a>} />);

describe("CouriersPage", () => {
  afterEach(() => window.localStorage.clear());

  it("says it is coming, what it will do, how orders ship today, and leads to the shipping ways", () => {
    open();
    expect(screen.getByRole("heading", { name: "Couriers & shipping" })).toBeInTheDocument();
    expect(screen.getByText("Soon")).toBeInTheDocument();
    expect(screen.getByText("Book a pick-up from the order")).toBeInTheDocument();
    expect(screen.getByText(/No courier can be connected yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Your shipping ways" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("works in Arabic", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    open();
    expect(screen.getByRole("heading", { name: "شركات الشحن" })).toBeInTheDocument();
    expect(screen.getByText("قريب")).toBeInTheDocument();
  });
});
