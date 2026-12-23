import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { AdminStore, StoreNumbers } from "../../shared/sites.service";
import { StoresPage } from "./stores.page";

const STORES = "/v1/admin/stores";
const NUMBERS = "/v1/admin/stores/numbers";
const CATALOG = "/v1/admin/catalog/numbers";
const DRAFTS = "/v1/admin/catalog/drafts/numbers";
const PAGES = "/v1/admin/store-pages/numbers";
const INBOX = "/v1/admin/store-messages/numbers";
const inboxNumbers = { days: 30, messages: 17, chats: 23, unanswered: 2, chatOn: 6 };
const DOMAINS = "/v1/admin/stores/domain-numbers";
const domainNumbers = { offered: true, live: 8, connecting: 2, unproved: 1, stopped: 0, removalsWaiting: 0, removalsStuck: 1 };
const CHECKOUT = "/v1/admin/catalog/checkout/numbers";
const PAYMENTS = "/v1/admin/catalog/payments/numbers";
const paymentNumbers = { storesConnected: 4, storesStopped: 1, awaiting: 2, paidLast7Days: 9, endedUnpaidLast7Days: 3, mismatchesLast7Days: 0 };
const checkoutNumbers = { storesTakingOrders: 3, carts: 11, ordersLast7Days: 14, chatOrdersLast7Days: 5, linkOrdersLast7Days: 4, campaignsWithCost: 2 };
const pageNumbers = { pages: 18, published: 13, written: 21, failed: 3, running: 0 };
const draftNumbers = { made: 31, failed: 4, running: 2, waiting: 9 };
const catalogNumbers = { storesWithProducts: 7, products: 40, published: 22, archived: 3, variants: 95, outOfStock: 8, addedLast7Days: 6 };

const numbers: StoreNumbers = { setUp: 12, published: 5, suspended: 1, setUpLast7Days: 3, publishedLast7Days: 2, openReports: 4, blockedAddresses: 6, fillsUsed: 9, fillsFailed: 2, fillsRunning: 1 };
const store = (extra: Partial<AdminStore> = {}): AdminStore => ({
  id: "s1",
  slug: "test-store-1",
  url: "https://test-store-1.stores.test",
  accountId: "a1",
  workspaceId: "w1",
  workspaceName: "Test Business 1",
  ownerEmail: "owner-1@example.test",
  state: "published",
  setUpAt: "2026-01-02T10:00:00.000Z",
  publishedAt: "2026-01-03T10:00:00.000Z",
  suspendedAt: null,
  openReports: 2,
  ownDomain: null,
  ...extra,
});

function renderPage(props: Partial<ComponentProps<typeof StoresPage>> = {}) {
  const calls = { onFilter: vi.fn(), onSearch: vi.fn(), onClear: vi.fn() };
  const view = renderWithApp(
    <StoresPage
      filter="all"
      q=""
      {...calls}
      accountLink={(item, children) => <a href={`/accounts/${item.accountId}`}>{children}</a>}
      reportsLink={(children) => <a href="/store-reports">{children}</a>}
      actions={(item) => <button type="button">{`Act on ${item.slug}`}</button>}
      {...props}
    />,
  );
  return { ...view, ...calls };
}

describe("StoresPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads, then shows the numbers and each store with its owner, state, reports and actions", async () => {
    mockApi({
      [`GET ${CATALOG}`]: () => ok(catalogNumbers),
      [`GET ${CHECKOUT}`]: () => ok(checkoutNumbers),
      [`GET ${PAYMENTS}`]: () => ok(paymentNumbers),
      [`GET ${DRAFTS}`]: () => ok(draftNumbers),
      [`GET ${PAGES}`]: () => ok(pageNumbers),
      [`GET ${INBOX}`]: () => ok(inboxNumbers),
      [`GET ${DOMAINS}`]: () => ok(domainNumbers),
      [`GET ${NUMBERS}`]: () => ok(numbers),
      [`GET ${STORES}`]: () =>
        ok({ items: [store({ ownDomain: { hostname: "www.example.com", status: "live" } }), store({ id: "s2", slug: "test-store-2", url: null, state: "suspended", suspendedAt: "2026-01-04T10:00:00.000Z", publishedAt: null, ownerEmail: "", openReports: 0 })], nextCursor: null }),
    });
    renderPage();
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    // Each number keeps its place while it is read.
    expect(within(screen.getByRole("group", { name: "Published" })).getByText("—")).toBeInTheDocument();

    const first = (await screen.findByRole("rowheader", { name: /test-store-1/ })).closest("tr")!;
    expect(within(first).getByRole("link", { name: "test-store-1" })).toHaveAttribute("href", "https://test-store-1.stores.test");
    expect(within(first).getByText("Test Business 1")).toBeInTheDocument();
    expect(within(first).getByText("www.example.com")).toBeInTheDocument();
    expect(within(first).getByRole("link", { name: "owner-1@example.test" })).toHaveAttribute("href", "/accounts/a1");
    expect(within(first).getByText("Published")).toBeInTheDocument();
    expect(within(first).getByRole("button", { name: "Act on test-store-1" })).toBeInTheDocument();

    const second = screen.getByRole("rowheader", { name: /test-store-2/ }).closest("tr")!;
    expect(within(second).queryByRole("link", { name: "test-store-2" })).not.toBeInTheDocument();
    expect(within(second).getByText("Suspended")).toBeInTheDocument();
    expect(within(second).getByText("Never")).toBeInTheDocument();
    expect(within(second).getByText("No owner")).toBeInTheDocument();

    const published = await screen.findByRole("group", { name: "Published" });
    expect(within(published).getByText("5")).toBeInTheDocument();
    expect(within(published).getByText("2 in the last 7 days")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Suspended" })).getByText("6 addresses taken back")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Sites drafted, 30 days" })).getByText("2 failed, 1 running now")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Open reports" })).getByRole("link", { name: "Read the reports" })).toHaveAttribute("href", "/store-reports");
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });

  it("asks the API for the filter and the search, and loads the next page", async () => {
    const requests = mockApi({
      [`GET ${CATALOG}`]: () => ok(catalogNumbers),
      [`GET ${CHECKOUT}`]: () => ok(checkoutNumbers),
      [`GET ${PAYMENTS}`]: () => ok(paymentNumbers),
      [`GET ${DRAFTS}`]: () => ok(draftNumbers),
      [`GET ${PAGES}`]: () => ok(pageNumbers),
      [`GET ${INBOX}`]: () => ok(inboxNumbers),
      [`GET ${DOMAINS}`]: () => ok(domainNumbers),
      [`GET ${NUMBERS}`]: () => ok(numbers),
      [`GET ${STORES}`]: (request) =>
        new URL(request.url).searchParams.get("cursor") ? ok({ items: [store({ id: "s2", slug: "test-store-2" })], nextCursor: null }) : ok({ items: [store()], nextCursor: "next-1" }),
    });
    const { onSearch } = renderPage({ filter: "reported", q: "test" });
    await screen.findByRole("rowheader", { name: /test-store-1/ });
    const asked = new URL(requests.find((request) => new URL(request.url).pathname === STORES)!.url).searchParams;
    expect(asked.get("filter")).toBe("reported");
    expect(asked.get("q")).toBe("test");

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByRole("rowheader", { name: /test-store-2/ })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: /test-store-1/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "  shop " } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(onSearch).toHaveBeenCalledWith("shop");
  });

  it("says when there is no store yet, and when none matches, with the way back to all", async () => {
    mockApi({ [`GET ${CATALOG}`]: () => ok(catalogNumbers),
      [`GET ${CHECKOUT}`]: () => ok(checkoutNumbers),
      [`GET ${PAYMENTS}`]: () => ok(paymentNumbers),
      [`GET ${DRAFTS}`]: () => ok(draftNumbers),
      [`GET ${PAGES}`]: () => ok(pageNumbers),
      [`GET ${INBOX}`]: () => ok(inboxNumbers),
      [`GET ${DOMAINS}`]: () => ok(domainNumbers),
      [`GET ${NUMBERS}`]: () => ok(numbers), [`GET ${STORES}`]: () => ok({ items: [], nextCursor: null }) });
    const first = renderPage();
    expect(await screen.findByText(/No store has an address yet\./)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    first.unmount();

    const { onClear } = renderPage({ filter: "suspended" });
    expect(await screen.findByText("No store matches.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show all stores" }));
    expect(onClear).toHaveBeenCalled();
  });

  it("shows carts and orders across every store, and their own failure with a way to try again", async () => {
    let fail = true;
    mockApi({
      [`GET ${CATALOG}`]: () => ok(catalogNumbers),
      [`GET ${CHECKOUT}`]: () => (fail ? apiError(403, "forbidden") : ok(checkoutNumbers)),
      [`GET ${PAYMENTS}`]: () => ok(paymentNumbers),
      [`GET ${DRAFTS}`]: () => ok(draftNumbers),
      [`GET ${PAGES}`]: () => ok(pageNumbers),
      [`GET ${INBOX}`]: () => ok(inboxNumbers),
      [`GET ${DOMAINS}`]: () => ok(domainNumbers),
      [`GET ${NUMBERS}`]: () => ok(numbers),
      [`GET ${STORES}`]: () => ok({ items: [], nextCursor: null }),
    });
    renderPage();
    const orders = within(screen.getByRole("region", { name: "Orders" }));
    expect(within(orders.getByRole("group", { name: "Carts in use" })).getByText("—")).toBeInTheDocument();
    expect(await orders.findByText(/The order numbers could not be read./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(orders.getByRole("button", { name: "Try again" }));
    expect(await within(orders.getByRole("group", { name: "Orders, last 7 days" })).findByText("14")).toBeInTheDocument();
    expect(orders.getByText("5 through chat, 4 from tracked links")).toBeInTheDocument();
    expect(within(orders.getByRole("group", { name: "Stores taking orders" })).getByText("3")).toBeInTheDocument();
  });

  it("shows online payments across every store, and their own failure with a way to try again", async () => {
    let fail = true;
    mockApi({
      [`GET ${CATALOG}`]: () => ok(catalogNumbers),
      [`GET ${CHECKOUT}`]: () => ok(checkoutNumbers),
      [`GET ${PAYMENTS}`]: () => (fail ? apiError(500, "internal_error") : ok(paymentNumbers)),
      [`GET ${DRAFTS}`]: () => ok(draftNumbers),
      [`GET ${PAGES}`]: () => ok(pageNumbers),
      [`GET ${INBOX}`]: () => ok(inboxNumbers),
      [`GET ${DOMAINS}`]: () => ok(domainNumbers),
      [`GET ${NUMBERS}`]: () => ok(numbers),
      [`GET ${STORES}`]: () => ok({ items: [], nextCursor: null }),
    });
    renderPage();
    const payments = within(screen.getByRole("region", { name: "Online payment" }));
    expect(within(payments.getByRole("group", { name: "Waiting for payment" })).getByText("—")).toBeInTheDocument();
    expect(await payments.findByText(/The payment numbers could not be read./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(payments.getByRole("button", { name: "Try again" }));
    expect(await within(payments.getByRole("group", { name: "Stores with a gateway" })).findByText("4")).toBeInTheDocument();
    expect(payments.getByText("1 stopped: keys refused")).toBeInTheDocument();
    expect(payments.getByText("3 ended unpaid")).toBeInTheDocument();
    expect(within(payments.getByRole("group", { name: "Messages that did not match" })).getByText("0")).toBeInTheDocument();
  });

  it("shows the catalog's numbers across every store, and their own failure with a way to try again", async () => {
    let fail = true;
    mockApi({
      [`GET ${CATALOG}`]: () => (fail ? apiError(403, "forbidden") : ok(catalogNumbers)),
      [`GET ${CHECKOUT}`]: () => ok(checkoutNumbers),
      [`GET ${PAYMENTS}`]: () => ok(paymentNumbers),
      [`GET ${DRAFTS}`]: () => ok(draftNumbers),
      [`GET ${PAGES}`]: () => ok(pageNumbers),
      [`GET ${INBOX}`]: () => ok(inboxNumbers),
      [`GET ${DOMAINS}`]: () => ok(domainNumbers),
      [`GET ${NUMBERS}`]: () => ok(numbers),
      [`GET ${STORES}`]: () => ok({ items: [], nextCursor: null }),
    });
    renderPage();
    const products = within(screen.getByRole("region", { name: "Products" }));
    // Each number keeps its place while it is read, and after a failure.
    expect(within(products.getByRole("group", { name: "Variants" })).getByText("—")).toBeInTheDocument();
    expect(await products.findByText(/The product numbers could not be read\./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(products.getByRole("button", { name: "Try again" }));
    expect(await within(products.getByRole("group", { name: "Products on a store" })).findByText("22")).toBeInTheDocument();
    expect(within(products.getByRole("group", { name: "Products" })).getByText("6 added in the last 7 days, 3 archived")).toBeInTheDocument();
    expect(within(products.getByRole("group", { name: "Variants" })).getByText("8 on a store with none left")).toBeInTheDocument();
    expect(within(products.getByRole("group", { name: "Stores with products" })).getByText("7")).toBeInTheDocument();
  });

  it("shows the messages' numbers, counts only, and their own failure with a way to try again", async () => {
    let fail = true;
    mockApi({
      [`GET ${CATALOG}`]: () => ok(catalogNumbers),
      [`GET ${CHECKOUT}`]: () => ok(checkoutNumbers),
      [`GET ${PAYMENTS}`]: () => ok(paymentNumbers),
      [`GET ${DRAFTS}`]: () => ok(draftNumbers),
      [`GET ${PAGES}`]: () => ok(pageNumbers),
      [`GET ${INBOX}`]: () => (fail ? apiError(500, "internal_error") : ok(inboxNumbers)),
      [`GET ${DOMAINS}`]: () => ok(domainNumbers),
      [`GET ${NUMBERS}`]: () => ok(numbers),
      [`GET ${STORES}`]: () => ok({ items: [], nextCursor: null }),
    });
    renderPage();
    const inbox = within(screen.getByRole("region", { name: "Messages and chats" }));
    expect(within(inbox.getByRole("group", { name: "Chats" })).getByText("—")).toBeInTheDocument();
    expect(await inbox.findByText(/The messages' numbers could not be read./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(inbox.getByRole("button", { name: "Try again" }));
    expect(await within(inbox.getByRole("group", { name: "Chats" })).findByText("23")).toBeInTheDocument();
    expect(within(inbox.getByRole("group", { name: "Messages" })).getByText("In the last 30 days")).toBeInTheDocument();
    expect(within(inbox.getByRole("group", { name: "Chats waiting for an answer" })).getByText("2")).toBeInTheDocument();
    expect(within(inbox.getByRole("group", { name: "Stores with chat on" })).getByText("6")).toBeInTheDocument();
  });

  it("shows the custom pages' numbers, and their own failure with a way to try again", async () => {
    let fail = true;
    mockApi({
      [`GET ${CATALOG}`]: () => ok(catalogNumbers),
      [`GET ${CHECKOUT}`]: () => ok(checkoutNumbers),
      [`GET ${PAYMENTS}`]: () => ok(paymentNumbers),
      [`GET ${DRAFTS}`]: () => ok(draftNumbers),
      [`GET ${PAGES}`]: () => (fail ? apiError(403, "forbidden") : ok(pageNumbers)),
      [`GET ${INBOX}`]: () => ok(inboxNumbers),
      [`GET ${DOMAINS}`]: () => ok(domainNumbers),
      [`GET ${NUMBERS}`]: () => ok(numbers),
      [`GET ${STORES}`]: () => ok({ items: [], nextCursor: null }),
    });
    renderPage();
    const pages = within(screen.getByRole("region", { name: "Custom pages" }));
    expect(within(pages.getByRole("group", { name: "Pages" })).getByText("—")).toBeInTheDocument();
    expect(await pages.findByText(/The custom pages' numbers could not be read\./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(pages.getByRole("button", { name: "Try again" }));
    expect(await within(pages.getByRole("group", { name: "Pages" })).findByText("18")).toBeInTheDocument();
    expect(within(pages.getByRole("group", { name: "Pages" })).getByText("13 public")).toBeInTheDocument();
    expect(within(pages.getByRole("group", { name: "Written by the Web designer" })).getByText("21")).toBeInTheDocument();
    expect(within(pages.getByRole("group", { name: "Runs that wrote none" })).getByText("3")).toBeInTheDocument();
  });

  it("shows the Store manager's numbers, and their own failure with a way to try again", async () => {
    let fail = true;
    mockApi({
      [`GET ${CATALOG}`]: () => ok(catalogNumbers),
      [`GET ${CHECKOUT}`]: () => ok(checkoutNumbers),
      [`GET ${PAYMENTS}`]: () => ok(paymentNumbers),
      [`GET ${DRAFTS}`]: () => (fail ? apiError(403, "forbidden") : ok(draftNumbers)),
      [`GET ${NUMBERS}`]: () => ok(numbers),
      [`GET ${STORES}`]: () => ok({ items: [], nextCursor: null }),
    });
    renderPage();
    const manager = within(screen.getByRole("region", { name: "Store manager" }));
    expect(within(manager.getByRole("group", { name: "Drafts made" })).getByText("—")).toBeInTheDocument();
    expect(await manager.findByText(/The Store manager's numbers could not be read\./)).toBeInTheDocument();
    fail = false;
    fireEvent.click(manager.getByRole("button", { name: "Try again" }));
    expect(await within(manager.getByRole("group", { name: "Drafts made" })).findByText("31")).toBeInTheDocument();
    expect(within(manager.getByRole("group", { name: "Runs that made none" })).getByText("4")).toBeInTheDocument();
    expect(within(manager.getByRole("group", { name: "Running now" })).getByText("2")).toBeInTheDocument();
    expect(within(manager.getByRole("group", { name: "Waiting for an answer" })).getByText("9")).toBeInTheDocument();
  });

  it("says what failed, the list or the numbers, each with its own way to try again", async () => {
    let fail = true;
    mockApi({
      [`GET ${CATALOG}`]: () => ok(catalogNumbers),
      [`GET ${CHECKOUT}`]: () => ok(checkoutNumbers),
      [`GET ${PAYMENTS}`]: () => ok(paymentNumbers),
      [`GET ${DRAFTS}`]: () => ok(draftNumbers),
      [`GET ${PAGES}`]: () => ok(pageNumbers),
      [`GET ${INBOX}`]: () => ok(inboxNumbers),
      [`GET ${DOMAINS}`]: () => ok(domainNumbers),
      [`GET ${NUMBERS}`]: () => (fail ? apiError(403, "forbidden") : ok(numbers)),
      [`GET ${STORES}`]: () => (fail ? apiError(403, "forbidden") : ok({ items: [store()], nextCursor: null })),
    });
    renderPage();
    expect(await screen.findByText(/The stores could not be read\./)).toBeInTheDocument();
    expect(await screen.findByText(/The numbers could not be read\./)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    // The filter and the search stay usable.
    expect(screen.getByLabelText("Search")).toBeEnabled();

    fail = false;
    for (const button of screen.getAllByRole("button", { name: "Try again" })) fireEvent.click(button);
    expect(await screen.findByRole("rowheader", { name: /test-store-1/ })).toBeInTheDocument();
    expect(await within(screen.getByRole("group", { name: "Stores set up" })).findByText("12")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});
