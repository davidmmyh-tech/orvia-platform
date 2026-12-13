import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { BillingCountryDialog } from "./billing-country.dialog";

describe("BillingCountryDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("starts on the current country, needs a reason, and sends the chosen country's code", async () => {
    const requests = mockApi({ "PUT /v1/admin/customer-accounts/a1/billing-country": () => ok({}) });
    renderWithApp(<BillingCountryDialog accountId="a1" current="EG" />);
    fireEvent.click(screen.getByRole("button", { name: "Change billing country" }));
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    // The picker starts on the current country and only offers real ones: just the reason is missing.
    expect(await screen.findByText("Fill this in.")).toBeInTheDocument();
    expect(screen.getByLabelText("Country")).toHaveTextContent("Egypt");

    fireEvent.click(screen.getByLabelText("Country"));
    const search = screen.getByLabelText("Search countries");
    fireEvent.change(search, { target: { value: "saudi" } });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(screen.getByLabelText("Country")).toHaveTextContent("Saudi Arabia");
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), { target: { value: "The business moved." } });
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Changed. It applies from the next renewal.");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ country: "SA", reason: "The business moved." });
  });
});
