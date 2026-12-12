import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { BillingCountryDialog } from "./billing-country.dialog";

describe("BillingCountryDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("needs a two-letter code and a reason, and sends the code in upper case", async () => {
    const requests = mockApi({ "PUT /v1/admin/customer-accounts/a1/billing-country": () => ok({}) });
    renderWithApp(<BillingCountryDialog accountId="a1" current="EG" />);
    fireEvent.click(screen.getByRole("button", { name: "Change billing country" }));
    fireEvent.change(screen.getByLabelText("Country code"), { target: { value: "s" } });
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(await screen.findByText("Check this field.")).toBeInTheDocument();
    expect(screen.getByText("Fill this in.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Country code"), { target: { value: "sa" } });
    fireEvent.change(screen.getByLabelText("Reason (for the audit record)"), { target: { value: "The business moved." } });
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Changed. It applies from the next renewal.");
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({ country: "SA", reason: "The business moved." });
  });
});
