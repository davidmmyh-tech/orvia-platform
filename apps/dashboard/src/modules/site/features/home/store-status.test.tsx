import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import type { Store } from "../../shared/site.service";
import { StoreStatus } from "./store-status";

const STORE = "GET /v1/workspaces/w1/store";
const draft: Store = {
  id: "s1",
  setUp: true,
  slug: "test-store-1",
  host: "test-store-1.stores.test",
  ownHost: null,
  url: "https://test-store-1.stores.test",
  domain: "stores.test",
  slugHoldDays: 90,
  languages: ["en"],
  defaultLanguage: "en",
  state: "draft",
  publish: { allowed: true, refusal: null },
  website: { on: true, given: false },
  suggested: null,
  canEdit: true,
};
const show = () => renderWithRouter(<StoreStatus workspaceId="w1" />, "/w/w1");

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

/** workspace-home.md, Your store */
describe("StoreStatus", () => {
  it("says a draft is seen only inside, with the way to the website page", async () => {
    mockApi({ [STORE]: () => ok(draft) });
    await show();
    expect(
      await screen.findByText("Your store is a draft. Only your workspace can see it."),
    ).toBeInTheDocument();
    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open your website" })).toHaveAttribute(
      "href",
      "/w/w1/website",
    );
  });

  it("leads to a live store", async () => {
    mockApi({ [STORE]: () => ok({ ...draft, state: "published" }) });
    await show();
    expect(await screen.findByText("Your store is live.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Visit your store" })).toHaveAttribute(
      "href",
      "https://test-store-1.stores.test",
    );
  });

  it("says when the store is not set up", async () => {
    mockApi({ [STORE]: () => ok({ ...draft, setUp: false, slug: null, host: null, url: null }) });
    await show();
    expect(await screen.findByText("Your store is not set up yet.")).toBeInTheDocument();
    expect(screen.queryByText("Draft")).not.toBeInTheDocument();
  });

  it("says when it did not load, and tries again", async () => {
    let fail = true;
    mockApi({ [STORE]: () => (fail ? apiError(500, "internal_error") : ok(draft)) });
    await show();
    expect(
      await screen.findByText(/Your store did not load\./, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Draft")).toBeInTheDocument();
  });
});
