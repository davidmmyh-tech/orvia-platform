import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { AccountWebsitesSection } from "./account-websites.section";

const WEBSITES = "/v1/admin/customer-accounts/a1/websites";
const row = (extra: object) => ({ workspaceId: "w1", workspaceName: "Test Business 1", locked: false, website: { on: false, given: false }, has: false, slug: null, state: "draft", ...extra });
const filled = {
  workspaces: [
    row({ slug: "test-store-1" }),
    row({ workspaceId: "w2", workspaceName: "Test Business 2", website: { on: true, given: false }, has: true, slug: "test-store-2", state: "published" }),
    row({ workspaceId: "w3", workspaceName: "Test Business 3", locked: true, website: { on: false, given: true }, slug: "test-store-3", state: "unavailable" }),
  ],
};

describe("AccountWebsitesSection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads, then lists each workspace with its website and its store", async () => {
    mockApi({ [`GET ${WEBSITES}`]: () => ok(filled) });
    renderWithApp(<AccountWebsitesSection accountId="a1" />);
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    const first = (await screen.findByRole("rowheader", { name: "Test Business 1" })).closest("tr")!;
    expect(within(first).getByText("None")).toBeInTheDocument();
    expect(within(first).getByText("test-store-1")).toBeInTheDocument();
    expect(within(first).getByText("Draft")).toBeInTheDocument();
    expect(within(first).getByRole("button", { name: "Give a website: Test Business 1" })).toBeInTheDocument();

    const second = screen.getByRole("rowheader", { name: "Test Business 2" }).closest("tr")!;
    expect(within(second).getByText("Switched on")).toBeInTheDocument();
    expect(within(second).getByText("Published")).toBeInTheDocument();

    const third = screen.getByRole("rowheader", { name: /Test Business 3/ }).closest("tr")!;
    expect(within(third).getByText("Locked")).toBeInTheDocument();
    expect(within(third).getByText("Given by staff")).toBeInTheDocument();
    expect(within(third).getByText("Not counted now: no paid plan, or the workspace is locked.")).toBeInTheDocument();
    expect(within(third).getByRole("button", { name: "Take the website back: Test Business 3" })).toBeInTheDocument();
  });

  it("says when there is no workspace, and when the list cannot be read", async () => {
    let fail = false;
    mockApi({ [`GET ${WEBSITES}`]: () => (fail ? apiError(403, "forbidden") : ok({ workspaces: [] })) });
    const { unmount } = renderWithApp(<AccountWebsitesSection accountId="a1" />);
    expect(await screen.findByText("No workspaces.")).toBeInTheDocument();
    unmount();
    fail = true;
    renderWithApp(<AccountWebsitesSection accountId="a1" />);
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("gives a workspace a website with a reason; the row changes when the dialog closes", async () => {
    const given = { workspaces: [row({ slug: "test-store-1", website: { on: false, given: true }, has: true })] };
    const requests = mockApi({
      [`GET ${WEBSITES}`]: () => ok({ workspaces: [row({ slug: "test-store-1" })] }),
      [`PUT ${WEBSITES}/w1`]: () => ok(given),
    });
    renderWithApp(<AccountWebsitesSection accountId="a1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Give a website: Test Business 1" }));
    const dialog = await screen.findByRole("dialog", { name: "Give Test Business 1 a website?" });

    // No reason: nothing is sent, and the field says why.
    fireEvent.click(within(dialog).getByRole("button", { name: "Give a website" }));
    expect(await within(dialog).findByText("Say why, in at least 3 characters.")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "PUT")).toBe(false);

    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Testing a store before launch" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Give a website" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent("Given.");
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({ given: true, reason: "Testing a store before launch" });

    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(await screen.findByText("Given by staff")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take the website back: Test Business 1" })).toBeInTheDocument();
  });

  it("keeps the dialog and the reason when the API refuses", async () => {
    mockApi({
      [`GET ${WEBSITES}`]: () => ok({ workspaces: [row({ website: { on: false, given: true } })] }),
      [`PUT ${WEBSITES}/w1`]: () => apiError(404, "not_found"),
    });
    renderWithApp(<AccountWebsitesSection accountId="a1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Take the website back: Test Business 1" }));
    const dialog = await screen.findByRole("dialog", { name: "Take the website back from Test Business 1?" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "The test is over" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Take the website back" }));
    await waitFor(() => expect(within(dialog).getByRole("alert")).toBeInTheDocument());
    expect(within(dialog).getByLabelText("Reason")).toHaveValue("The test is over");
  });
});
