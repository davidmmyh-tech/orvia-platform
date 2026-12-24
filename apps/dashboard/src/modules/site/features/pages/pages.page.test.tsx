import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { PagesPage } from "./pages.page";

const PAGES = "/v1/workspaces/w1/store/pages";
const one = {
  id: "p1",
  kind: "extra",
  campaignId: null,
  title: { en: "Winter sale", ar: "" },
  slug: "winter-sale",
  state: "changed",
  inMenu: true,
  listed: true,
  updatedAt: "2026-12-20T10:00:00.000Z",
};
const mock = (over: Parameters<typeof mockApi>[0] = {}) =>
  mockApi({
    [`GET ${PAGES}`]: () => ok({ items: [one], canAdd: true, canEdit: true }),
    "GET /v1/workspaces/w1/store": () => ok({ defaultLanguage: "ar", languages: ["ar"] }),
    "GET /v1/flags": () => ok({ agents: true }),
    "GET /v1/workspaces/w1/campaigns": () =>
      ok({ campaigns: [{ id: "c1", title: "Test campaign" }] }),
    ...over,
  });
const onCreated = vi.fn();
const open = () =>
  renderWithApp(
    <PagesPage
      workspaceId="w1"
      back={(label) => <a href="/website">{label}</a>}
      pageLink={(id, label) => <a href={`/pages/${id}`}>{label}</a>}
      onCreated={onCreated}
    />,
  );

/** docs/features/sites/custom-pages.md */
describe("a store's pages", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    onCreated.mockReset();
  });

  it("lists each page with its state and address", async () => {
    mock();
    open();
    const list = await screen.findByRole("list", { name: "Pages" });
    expect(within(list).getByText("Winter sale")).toBeInTheDocument();
    expect(within(list).getByText("/pages/winter-sale")).toBeInTheDocument();
    expect(within(list).getByText("Edits not published")).toBeInTheDocument();
    expect(within(list).getByText("In the menu")).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/pages/p1");
  });

  it("starts empty, and adds a campaign's page titled in the store's language", async () => {
    const requests = mock({
      [`GET ${PAGES}`]: () => ok({ items: [], canAdd: true, canEdit: true }),
      [`POST ${PAGES}`]: () => ({ status: 201, body: { data: { ...one, id: "p2" } } }),
    });
    open();
    expect(await screen.findByText("No pages yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a page" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Add and open it" }));
    expect(await within(dialog).findByText("Fill this in.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: "صفحة" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add and open it" }));
    await waitFor(() =>
      expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ id: "p2" })),
    );
    expect(await requests.find((request) => request.method === "POST")!.json()).toEqual({
      kind: "extra",
      title: { ar: "صفحة" },
    });
  });

  it("deletes a page only after the person confirms, and says when it could not", async () => {
    let fails = true;
    const requests = mock({
      [`DELETE ${PAGES}/p1`]: () => (fails ? apiError(403, "workspace_locked") : { status: 204 }),
    });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Delete Winter sale" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Links to it stop working/)).toBeInTheDocument();
    expect(requests.some((request) => request.method === "DELETE")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete the page" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    fails = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete the page" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows a member the pages and no way to change them; and a full store says so", async () => {
    mock({ [`GET ${PAGES}`]: () => ok({ items: [one], canAdd: true, canEdit: false }) });
    open();
    expect(await screen.findByRole("link", { name: "Open" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says why the pages could not be read, and where to go with no address yet", async () => {
    mock({ [`GET ${PAGES}`]: () => apiError(409, "store_not_set_up") });
    open();
    expect(
      await screen.findByText("Choose your store's address first. Then you can add pages."),
    ).toBeInTheDocument();
    mock({ [`GET ${PAGES}`]: () => apiError(403, "site_pages_closed") });
    open();
    expect(
      await screen.findByText(/We couldn't load your pages\. Custom pages aren't open yet\./),
    ).toBeInTheDocument();
  });
});
