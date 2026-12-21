import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithApp } from "@/test/render";
import { WorkspacesPage } from "./workspaces.page";

const workspaces = [
  { id: "w1", accountId: "a1", name: "Test Business 1", locked: false },
  { id: "w2", accountId: "a1", name: "Second shop", locked: true },
];
const page = () => <WorkspacesPage workspaces={workspaces} add={null} actions={() => null} />;

describe("WorkspacesPage", () => {
  afterEach(() => window.localStorage.clear());

  it("marks a locked workspace and says what to do next", () => {
    renderWithApp(page());
    const row = screen.getByText("Second shop").closest("tr")!;
    expect(within(row).getByText("Locked")).toBeInTheDocument();
    expect(
      within(screen.getByText("Test Business 1").closest("tr")!).queryByText("Locked"),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/The account's owner unlocks it under Billing\./)).toBeInTheDocument();
  });

  it("works in Arabic", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    renderWithApp(page());
    expect(screen.getByText("مقفولة")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
