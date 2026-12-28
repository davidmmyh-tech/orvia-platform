import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithApp } from "@/test/render";
import { MarketplacesPage } from "./marketplaces.page";

const open = () => renderWithApp(<MarketplacesPage productsLink={(label) => <a href="/products">{label}</a>} />);

/** plans/16-marketplaces.md: told as coming, nothing to connect yet. */
describe("MarketplacesPage", () => {
  afterEach(() => window.localStorage.clear());

  it("says it is coming, what it will do, that nothing connects today, and leads to the products", () => {
    open();
    expect(screen.getByRole("heading", { name: "Marketplaces" })).toBeInTheDocument();
    const coming = within(screen.getByRole("list", { name: "Marketplaces coming" })).getAllByRole("listitem");
    expect(coming.slice(0, 3).map((item) => within(item).getByRole("img").getAttribute("alt"))).toEqual(["Amazon", "noon", "Jumia"]);
    expect(coming).toHaveLength(4);
    expect(within(coming[3]!).getByText("Your own online store, such as Shopify")).toBeInTheDocument();
    expect(coming.every((item) => within(item).getByText("Soon"))).toBe(true);
    expect(screen.getByText(/such as Amazon, noon and Jumia/)).toBeInTheDocument();
    expect(screen.getByText("One catalog, kept here")).toBeInTheDocument();
    expect(screen.getByText(/Nothing can be connected yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your products" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("works in Arabic", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    open();
    expect(screen.getByRole("heading", { name: "الماركت بليس" })).toBeInTheDocument();
    expect(screen.getAllByText("قريب")).toHaveLength(5);
    expect(screen.getByText("متجرك الأونلاين، زي Shopify")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Jumia" })).toBeInTheDocument();
  });
});
