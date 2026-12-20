import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { EditPricesDialog } from "./edit-prices.dialog";
import { activePackage } from "./test-data";

const PRICES = "/v1/admin/packages/p1/prices";

describe("EditPricesDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends every filled period in the smallest unit, with the page it came from", async () => {
    const requests = mockApi({ [`PUT ${PRICES}`]: () => ok({ ...activePackage, revision: 5 }), "GET /v1/admin/packages": () => ok([activePackage]) });
    renderWithApp(<EditPricesDialog pkg={activePackage} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit prices" }));
    expect(screen.getByRole("textbox", { name: "1 month, EGP" })).toHaveValue("1500");
    fireEvent.change(screen.getByRole("textbox", { name: "3 months, EGP" }), { target: { value: "4,050" } });
    fireEvent.change(screen.getByRole("textbox", { name: "12 months, EGP" }), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save prices" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const put = requests.find((r) => r.method === "PUT")!;
    expect(await put.json()).toEqual({
      revision: 4,
      prices: [
        { period: "month_1", amount: 150_000 },
        { period: "month_3", amount: 405_000 },
      ],
    });
  });

  it("shows each longer period's discount while typing", async () => {
    mockApi({});
    renderWithApp(<EditPricesDialog pkg={activePackage} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit prices" }));
    // 15,000 against 12 x 1,500 = 18,000: saves 3,000 (16%).
    expect(screen.getByText("Saves 16% (EGP 3,000) against monthly")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "3 months, EGP" }), { target: { value: "4050" } });
    expect(await screen.findByText("Saves 10% (EGP 450) against monthly")).toBeInTheDocument();
  });

  it("refuses an amount that is not one, under its period", async () => {
    const requests = mockApi({});
    renderWithApp(<EditPricesDialog pkg={activePackage} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit prices" }));
    fireEvent.change(screen.getByRole("textbox", { name: "1 month, EGP" }), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Save prices" }));
    expect(await screen.findByText("Enter an amount above 0, like 1500 or 49.90.")).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "PUT")).toHaveLength(0);
  });

  it("keeps the dialog open with the API's refusal", async () => {
    mockApi({ [`PUT ${PRICES}`]: () => apiError(409, "package_version_conflict") });
    renderWithApp(<EditPricesDialog pkg={activePackage} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit prices" }));
    fireEvent.click(screen.getByRole("button", { name: "Save prices" }));
    expect(await screen.findByText(/Someone changed this package while you were editing/)).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
