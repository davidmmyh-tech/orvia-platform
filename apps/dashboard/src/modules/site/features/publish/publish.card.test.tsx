import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { useQuery } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { storeQuery } from "../../shared/site-queries";
import type { Store } from "../../shared/site.service";
import { PublishCard } from "./publish.card";

const STORE = "/v1/workspaces/w1/store";
const PUBLISH = `${STORE}/publish`;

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
const published: Store = { ...draft, state: "published" };

/** The card on the store the page reads, as the route mounts it: a change shows when the store's query changes. */
function Mounted() {
  const store = useQuery(storeQuery("w1"));
  return store.data ? <PublishCard workspaceId="w1" store={store.data} /> : <p>reading</p>;
}

describe("PublishCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("publishes after a confirmation that says where; the card then shows the store is public", async () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    mockApi({
      [`GET ${STORE}`]: () => ok(draft),
      [`POST ${PUBLISH}`]: async () => {
        await held;
        return ok(published);
      },
    });
    renderWithApp(<Mounted />);
    expect(
      await screen.findByText("Your store is a draft. Nobody outside your team can see it."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Publish it to make it public at test-store-1.stores.test."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    const dialog = await screen.findByRole("dialog", { name: "Publish your store?" });
    expect(
      within(dialog).getByText(
        "It becomes public at once at test-store-1.stores.test. Your brief's link for where to send people becomes this address, so your team's campaigns lead to your store. You can take it back to a draft at any time.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Publish" }));
    // While it runs: the button loads, and the dialog cannot be left.
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Publish" })).toBeDisabled(),
    );
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    // Not optimistic: nothing says "public" before the API answers.
    expect(screen.queryByText("Your store is public at")).not.toBeInTheDocument();

    release();
    const link = await screen.findByRole("link", { name: "test-store-1.stores.test" });
    expect(link).toHaveAttribute("href", "https://test-store-1.stores.test");
    expect(link).toHaveAttribute("target", "_blank");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Unpublish" })).toBeInTheDocument();
    // A public store: how to tell search engines, with its sitemap's address.
    expect(
      screen.getByRole("heading", { name: "Help search engines find your store" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "https://test-store-1.stores.test/sitemap.xml" }),
    ).toHaveAttribute("href", "https://test-store-1.stores.test/sitemap.xml");
  });

  it("unpublishes after a confirmation, back to a draft", async () => {
    mockApi({ [`GET ${STORE}`]: () => ok(published), [`DELETE ${PUBLISH}`]: () => ok(draft) });
    renderWithApp(<Mounted />);
    fireEvent.click(await screen.findByRole("button", { name: "Unpublish" }));
    const dialog = await screen.findByRole("dialog", { name: "Take your store back to a draft?" });
    expect(
      within(dialog).getByText(
        "Visitors stop seeing it at once. Nothing is deleted, and the address stays yours. If your brief sends people to this address, that link is cleared.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Unpublish" }));
    expect(
      await screen.findByText("Your store is a draft. Nobody outside your team can see it."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument();
  });

  it("keeps a refusal in the dialog, in words, and reads the store again", async () => {
    let reads = 0;
    mockApi({
      [`GET ${STORE}`]: () => {
        reads += 1;
        return ok(draft);
      },
      [`POST ${PUBLISH}`]: () => apiError(403, "publishing_closed"),
    });
    renderWithApp(<Mounted />);
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    const dialog = await screen.findByRole("dialog", { name: "Publish your store?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Publish" }));
    expect(
      await within(dialog).findByText("Publishing stores isn't open yet."),
    ).toBeInTheDocument();
    await waitFor(() => expect(reads).toBe(2));
    // Leaving and coming back starts clean.
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    expect(
      within(await screen.findByRole("dialog")).queryByText("Publishing stores isn't open yet."),
    ).not.toBeInTheDocument();
  });

  it("offers no Publish while something stands in the way, and Unpublish for a store that is unavailable", () => {
    const { unmount } = renderWithApp(
      <PublishCard
        workspaceId="w1"
        store={{ ...draft, publish: { allowed: false, refusal: "website_not_paid" } }}
      />,
    );
    expect(
      screen.getByText("Your store is a draft. Nobody outside your team can see it."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Publish it to make it public/)).not.toBeInTheDocument();
    unmount();

    renderWithApp(
      <PublishCard
        workspaceId="w1"
        store={{
          ...draft,
          state: "unavailable",
          publish: { allowed: false, refusal: "workspace_locked" },
        }}
      />,
    );
    expect(
      screen.getByText(
        "Your store is published, but visitors see a page that says it is temporarily unavailable.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "A store that stays unavailable for long can lose its place in search results.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unpublish" })).toBeInTheDocument();
  });

  it("a member reads the state and changes nothing; a suspended store shows no card", () => {
    const { unmount } = renderWithApp(
      <PublishCard workspaceId="w1" store={{ ...published, canEdit: false }} />,
    );
    expect(screen.getByRole("link", { name: "test-store-1.stores.test" })).toBeInTheDocument();
    expect(
      screen.getByText("The account's owner or an admin publishes the store and takes it back."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    unmount();

    renderWithApp(
      <PublishCard
        workspaceId="w1"
        store={{
          ...draft,
          state: "suspended",
          publish: { allowed: false, refusal: "store_suspended" },
        }}
      />,
    );
    expect(screen.queryByRole("region", { name: "Publishing" })).not.toBeInTheDocument();
  });

  it("shows the address as text when the API cannot say where stores are served", () => {
    renderWithApp(<PublishCard workspaceId="w1" store={{ ...published, url: null }} />);
    expect(screen.getByText("test-store-1.stores.test")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByText("Help search engines find your store")).not.toBeInTheDocument();
  });

  it("says nothing about search engines for a store that is not public", () => {
    renderWithApp(<PublishCard workspaceId="w1" store={draft} />);
    expect(screen.queryByText("Help search engines find your store")).not.toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    renderWithApp(<PublishCard workspaceId="w1" store={draft} />);
    expect(screen.getByRole("region", { name: "النشر" })).toBeInTheDocument();
    expect(screen.getByText("متجرك مسودة. محدش بره فريقك يقدر يشوفه.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "انشر" }));
    expect(await screen.findByRole("dialog", { name: "تنشر متجرك؟" })).toBeInTheDocument();
  });

  it("tells a public store's owner about search engines in Arabic, the address left to right", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    renderWithApp(<PublishCard workspaceId="w1" store={published} />);
    expect(
      screen.getByRole("heading", { name: "ساعد محركات البحث تلاقي متجرك" }),
    ).toBeInTheDocument();
    expect(screen.getByText("https://test-store-1.stores.test/sitemap.xml")).toHaveAttribute(
      "dir",
      "ltr",
    );
  });
});
