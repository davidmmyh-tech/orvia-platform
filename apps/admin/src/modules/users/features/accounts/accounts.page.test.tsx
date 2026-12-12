import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { accountSummary, overview } from "../../shared/test-data";
import { AccountsPage } from "./accounts.page";

const link = (_: unknown, children: React.ReactNode) => <a href="#account">{children}</a>;

describe("AccountsPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the numbers and the accounts, each linked to its page", async () => {
    mockApi({
      "GET /v1/admin/customer-accounts/overview": () => ok(overview),
      "GET /v1/admin/customer-accounts": () => ok({ items: [{ ...accountSummary, suspended: true }], nextCursor: null }),
    });
    renderWithApp(<AccountsPage q="" onSearch={vi.fn()} accountLink={link} />);
    expect(await screen.findByRole("link", { name: "Test Business 1" })).toBeInTheDocument();
    expect(screen.getByText("owner-1@example.test")).toBeInTheDocument();
    expect(screen.getByText("Suspended", { selector: "[data-variant]" })).toBeInTheDocument();
    expect(await screen.findByText("12")).toBeInTheDocument();
    const signups = screen.getByRole("rowheader", { name: "Sign-ups started" }).closest("tr")!;
    expect(signups).toHaveTextContent("Sign-ups started53");
    expect(screen.getByText("The account purge has not run in the last 30 days.")).toBeInTheDocument();
  });

  it("searches what was typed, trimmed", () => {
    mockApi({
      "GET /v1/admin/customer-accounts/overview": () => ok(overview),
      "GET /v1/admin/customer-accounts": () => ok({ items: [], nextCursor: null }),
    });
    const onSearch = vi.fn();
    renderWithApp(<AccountsPage q="" onSearch={onSearch} accountLink={link} />);
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: " Test Bakery " } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(onSearch).toHaveBeenCalledWith("Test Bakery");
  });

  it("says when nothing matches", async () => {
    mockApi({
      "GET /v1/admin/customer-accounts/overview": () => ok(overview),
      "GET /v1/admin/customer-accounts": () => ok({ items: [], nextCursor: null }),
    });
    renderWithApp(<AccountsPage q="nobody" onSearch={vi.fn()} accountLink={link} />);
    expect(await screen.findByText('No accounts match "nobody".')).toBeInTheDocument();
  });
});
