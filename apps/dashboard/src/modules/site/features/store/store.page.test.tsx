import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { Store } from "../../shared/site.service";
import { StorePage } from "./store.page";

const STORE = "/v1/workspaces/w1/store";
const CHECK = `${STORE}/slug-check`;

const draft: Store = {
  id: "s1",
  setUp: false,
  slug: null,
  host: null,
  ownHost: null,
  url: null,
  domain: "stores.test",
  slugHoldDays: 90,
  languages: [],
  defaultLanguage: null,
  state: "draft",
  publish: { allowed: false, refusal: "store_not_set_up" },
  website: { on: false, given: false },
  suggested: { slug: "test-business-1" },
  canEdit: true,
};
const setUp: Store = {
  ...draft,
  setUp: true,
  slug: "test-store-1",
  host: "test-store-1.stores.test",
  url: "https://test-store-1.stores.test",
  languages: ["en", "ar"],
  defaultLanguage: "ar",
  publish: { allowed: false, refusal: "plan_required" },
  suggested: null,
};
const free = (request: Request) =>
  ok({ slug: new URL(request.url).searchParams.get("slug"), available: true, problem: null });
const billingLink = (label: string) => <a href="/billing">{label}</a>;

describe("StorePage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${STORE}`]: () => (fail ? apiError(500, "internal_error") : ok(setUp)) });
    renderWithApp(<StorePage workspaceId="w1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading your website…");
    // A server error is tried once more before the page gives up.
    expect(
      await screen.findByText(/We couldn't load your website\./, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Your website" })).toBeInTheDocument();
  });

  it("sets the store up: the offered address, checked while typed, then the facts", async () => {
    let store = draft;
    const requests = mockApi({
      [`GET ${STORE}`]: () => ok(store),
      [`GET ${CHECK}`]: free,
      [`PUT ${STORE}`]: async (request) => {
        const body = await request.json();
        store = { ...setUp, ...body, host: `${body.slug}.stores.test` };
        return ok(store);
      },
    });
    renderWithApp(<StorePage workspaceId="w1" billingLink={billingLink} />);
    expect(
      await screen.findByText("Choose an address and languages to start your store."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Status: Draft")).toBeInTheDocument();
    // Nothing to cancel before the store is set up, and billing lifts nothing yet.
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Go to billing" })).not.toBeInTheDocument();

    const address = screen.getByLabelText("Address");
    expect(address).toHaveValue("test-business-1");
    expect(screen.getByText(".stores.test")).toBeInTheDocument();
    expect(await screen.findByText("This address is free.")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "English" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Arabic" })).not.toBeChecked();

    // Not an address: the field says why and nothing is sent.
    fireEvent.change(address, { target: { value: "Test Store" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText("Use lowercase letters, numbers and single hyphens between them."),
    ).toBeInTheDocument();
    expect(requests.some((request) => request.method === "PUT")).toBe(false);

    fireEvent.change(address, { target: { value: "test-store-1" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Arabic" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((request) => request.method === "PUT")).toBe(true));
    const sent = await requests.find((request) => request.method === "PUT")!.json();
    expect(sent).toEqual({ slug: "test-store-1", languages: ["en", "ar"], defaultLanguage: "en" });

    const facts = await screen.findByRole("region", { name: "Address and languages" });
    expect(await within(facts).findByText("test-store-1.stores.test")).toBeInTheDocument();
    expect(within(facts).getByText("English and Arabic")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Building and previewing your store are free. To publish it, choose a plan.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to billing" })).toBeInTheDocument();
  });

  it("says when an address is taken or reserved, before saving and after", async () => {
    mockApi({
      [`GET ${STORE}`]: () => ok({ ...draft, suggested: { slug: null } }),
      [`GET ${CHECK}`]: (request) => {
        const slug = new URL(request.url).searchParams.get("slug");
        return ok({ slug, available: false, problem: slug === "admin" ? "reserved" : "taken" });
      },
      [`PUT ${STORE}`]: () => apiError(409, "slug_taken"),
    });
    renderWithApp(<StorePage workspaceId="w1" />);
    const address = await screen.findByLabelText("Address");
    fireEvent.change(address, { target: { value: "admin" } });
    expect(
      await screen.findByText("This address is reserved. Choose another."),
    ).toBeInTheDocument();
    fireEvent.change(address, { target: { value: "test-store-2" } });
    expect(
      await screen.findByText("Another store has this address. Choose another."),
    ).toBeInTheDocument();
    expect(address).toHaveAttribute("aria-invalid", "true");

    // The API's refusal lands under the field, and what was typed stays.
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(address).toHaveAttribute("aria-describedby", "store-slug-error"));
    expect(address).toHaveValue("test-store-2");
  });

  it("opens a set-up store's facts one at a time: Edit, then Cancel puts them back", async () => {
    mockApi({ [`GET ${STORE}`]: () => ok(setUp), [`GET ${CHECK}`]: free });
    renderWithApp(<StorePage workspaceId="w1" />);
    const facts = await screen.findByRole("region", { name: "Address and languages" });
    expect(within(facts).queryByLabelText("Address")).not.toBeInTheDocument();
    fireEvent.click(within(facts).getByRole("button", { name: "Edit" }));
    expect(within(facts).getByLabelText("Address")).toHaveValue("test-store-1");
    expect(
      within(facts).getByText(
        "If you change the address, the old one stays held for your account for 90 days.",
      ),
    ).toBeInTheDocument();
    // The last language cannot go without the field saying so.
    fireEvent.click(within(facts).getByRole("checkbox", { name: "English" }));
    fireEvent.click(within(facts).getByRole("checkbox", { name: "Arabic" }));
    fireEvent.click(within(facts).getByRole("button", { name: "Save" }));
    expect(await within(facts).findByText("Choose at least one.")).toBeInTheDocument();
    fireEvent.click(within(facts).getByRole("button", { name: "Cancel" }));
    expect(within(facts).getByText("test-store-1.stores.test")).toBeInTheDocument();
    expect(within(facts).getByText("English and Arabic")).toBeInTheDocument();
  });

  it("shows a member the store without the form", async () => {
    mockApi({ [`GET ${STORE}`]: () => ok({ ...draft, canEdit: false }) });
    renderWithApp(<StorePage workspaceId="w1" />);
    expect(
      await screen.findByText(
        "The account's owner or an admin chooses the address to start the store.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Address")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Address and languages" })).not.toBeInTheDocument();
  });

  it.each([
    [
      "plan_required",
      "draft",
      "Draft",
      "Building and previewing your store are free. To publish it, choose a plan.",
      true,
    ],
    [
      "website_not_paid",
      "unavailable",
      "Unavailable",
      "This workspace's website is not switched on. Switch it on in billing to publish the store.",
      true,
    ],
    [
      "workspace_locked",
      "unavailable",
      "Unavailable",
      "This workspace is locked, so its store cannot be published. Unlock it in billing.",
      true,
    ],
    [
      "store_suspended",
      "suspended",
      "Suspended",
      "This store is suspended. Visitors cannot open it, and its preview link is off. We emailed the account's owner about it.",
      false,
    ],
    [
      "publishing_closed",
      "draft",
      "Draft",
      "Publishing stores isn't open yet. You can build and preview your store until it is.",
      false,
    ],
    [null, "draft", "Draft", "This workspace has its website, so its store can be public.", false],
  ] as const)("says what stands in the way: %s", async (refusal, state, badge, text, billing) => {
    mockApi({
      [`GET ${STORE}`]: () =>
        ok({ ...setUp, state, publish: { allowed: refusal === null, refusal }, canEdit: false }),
    });
    renderWithApp(<StorePage workspaceId="w1" billingLink={billingLink} />);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByLabelText(`Status: ${badge}`)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Go to billing" }) !== null).toBe(billing);
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("has nothing in the way to say for a store that is public, and gives the cards the store", async () => {
    mockApi({
      [`GET ${STORE}`]: () =>
        ok({ ...setUp, state: "published", publish: { allowed: true, refusal: null } }),
    });
    renderWithApp(
      <StorePage
        workspaceId="w1"
        billingLink={billingLink}
        publishing={(store) => <p>publishing card: {store.state}</p>}
        preview={(canReset) => <p>preview card: {String(canReset)}</p>}
      />,
    );
    expect(await screen.findByLabelText("Status: Published")).toBeInTheDocument();
    expect(screen.getByText("publishing card: published")).toBeInTheDocument();
    expect(screen.getByText("preview card: true")).toBeInTheDocument();
    expect(
      screen.queryByText("This workspace has its website, so its store can be public."),
    ).not.toBeInTheDocument();
  });

  it("says which policies are missing before publishing, with the way to write them", async () => {
    const editorLink = (label: string) => <a href="/website/editor">{label}</a>;
    mockApi({
      [`GET ${STORE}`]: () =>
        ok({ ...setUp, publish: { allowed: false, refusal: "policies_missing" } }),
    });
    const { unmount } = renderWithApp(
      <StorePage workspaceId="w1" billingLink={billingLink} editorLink={editorLink} />,
    );
    expect(
      await screen.findByText(
        "Write your store's four policies to publish it: returns, shipping, privacy and terms of sale.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Write the policies" })).toHaveAttribute(
      "href",
      "/website/editor",
    );
    expect(screen.queryByRole("link", { name: "Go to billing" })).not.toBeInTheDocument();
    unmount();
    // A member cannot write them: the reason, without the way.
    mockApi({
      [`GET ${STORE}`]: () =>
        ok({ ...setUp, canEdit: false, publish: { allowed: false, refusal: "policies_missing" } }),
    });
    renderWithApp(<StorePage workspaceId="w1" billingLink={billingLink} editorLink={editorLink} />);
    expect(await screen.findByText(/four policies/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Write the policies" })).not.toBeInTheDocument();
  });

  it("warns before the main language of a set-up store is changed", async () => {
    mockApi({ [`GET ${STORE}`]: () => ok(setUp), [`GET ${CHECK}`]: free });
    renderWithApp(<StorePage workspaceId="w1" billingLink={billingLink} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const main = screen.getByRole("combobox", { name: "Main language" });
    expect(main).toHaveAccessibleDescription("Shoppers see this one first.");
    fireEvent.click(main);
    fireEvent.click(await screen.findByRole("option", { name: "English" }));
    expect(screen.getByRole("combobox", { name: "Main language" })).toHaveAccessibleDescription(
      "Your pages in English move to the start of your store's address. Links to the old addresses still work.",
    );
  });

  it("offers no preview of a suspended store: its link does not work", async () => {
    mockApi({
      [`GET ${STORE}`]: () =>
        ok({
          ...setUp,
          state: "suspended",
          publish: { allowed: false, refusal: "store_suspended" },
        }),
    });
    renderWithApp(
      <StorePage workspaceId="w1" billingLink={billingLink} preview={() => <p>preview card</p>} />,
    );
    expect(await screen.findByLabelText("Status: Suspended")).toBeInTheDocument();
    expect(screen.queryByText("preview card")).not.toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${STORE}`]: () => ok(setUp) });
    renderWithApp(<StorePage workspaceId="w1" billingLink={billingLink} />);
    expect(await screen.findByRole("heading", { name: "موقعك" })).toBeInTheDocument();
    expect(screen.getByLabelText("الحالة: مسودة")).toBeInTheDocument();
    expect(
      screen.getByText("بناء متجرك ومعاينته ببلاش. عشان تنشره، اختار باقة."),
    ).toBeInTheDocument();
    const facts = screen.getByRole("region", { name: "العنوان واللغات" });
    expect(within(facts).getByText("test-store-1.stores.test")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "روح للفواتير" })).toBeInTheDocument();
  });
});
