import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { AccountGrantsSection } from "./features/account-grants/account-grants.section";
import { DesignRequestPage } from "./features/request/design-request.page";
import { DesignRequestsPage } from "./features/requests/design-requests.page";

const LIST = "/v1/admin/design-requests";
const SETTINGS = "/v1/admin/designs/settings";
const row = {
  id: "r1",
  status: "submitted",
  statusSince: "2027-01-10T10:00:00.000Z",
  createdAt: "2027-01-10T10:00:00.000Z",
  ownerName: "Test Owner",
  workspaceName: "Test Business 1",
  paidWith: null,
  price: null,
  stuck: true,
};
const counts = [
  { status: "submitted", count: 1, stuck: 1 },
  { status: "in_progress", count: 2, stuck: 0 },
];
const request = (over: Record<string, unknown> = {}) => ({
  ...row,
  pages: ["home"],
  notes: "A calm shop.",
  declineReason: null,
  templateKey: null,
  changes: null,
  changesAt: null,
  endedAt: null,
  payBy: null,
  deliverBy: null,
  paymentId: null,
  checkoutUrl: null,
  canCancel: true,
  canAskChanges: false,
  references: [
    {
      id: "ref1",
      round: 0,
      url: "https://example.com/inspiration",
      note: "The large pictures.",
      pictureId: null,
      pictureRemoved: true,
    },
  ],
  accountId: "a1",
  workspaceId: "w1",
  storeSlug: "test-store-1",
  requestedByName: "Test Owner",
  priceReason: null,
  freeDesignsLeft: 0,
  canReview: true,
  canAccept: true,
  canDecline: true,
  canRelease: false,
  ...over,
});
const settings = { price: 500_000, revision: 1, privateTemplates: ["custom-1"] };

/** docs/features/sites/custom-designs.md */
describe("the admin's custom designs", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists the requests with counts and stuck ones, and sets the default price", async () => {
    const requests = mockApi({
      [`GET ${LIST}`]: () => ok({ requests: [row], counts }),
      [`GET ${SETTINGS}`]: () => ok(settings),
      [`PUT ${SETTINGS}/price`]: () => ok({ ...settings, price: 450_000, revision: 2 }),
    });
    renderWithApp(
      <DesignRequestsPage
        status={undefined}
        onStatus={() => {}}
        requestLink={(r, children) => <a href={`/designs/${r.id}`}>{children}</a>}
      />,
    );
    expect(await screen.findByRole("link", { name: "Test Business 1" })).toHaveAttribute(
      "href",
      "/designs/r1",
    );
    expect(screen.getAllByText("Stuck").length).toBeGreaterThan(1);
    expect(await screen.findByText(/5,000/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.change(screen.getByLabelText("Price in EGP"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Type an amount/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Price in EGP"), { target: { value: "4500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/4,500/)).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "PUT")!.json()).toEqual({
      price: 450_000,
      revision: 1,
    });
  });

  it("says when there is nothing waiting, and offers a retry when the list fails", async () => {
    let fails = true;
    mockApi({
      [`GET ${LIST}`]: () => (fails ? apiError(409, "conflict") : ok({ requests: [], counts: [] })),
      [`GET ${SETTINGS}`]: () => ok(settings),
    });
    renderWithApp(
      <DesignRequestsPage
        status={undefined}
        onStatus={() => {}}
        requestLink={(_, children) => children}
      />,
    );
    const retry = await screen.findByRole("button", { name: "Try again" });
    fails = false;
    fireEvent.click(retry);
    expect(await screen.findByText(/No request is waiting/)).toBeInTheDocument();
  });

  it("accepts at another price only with a reason", async () => {
    let current = request();
    const requests = mockApi({
      [`GET ${LIST}/r1`]: () => ok(current),
      [`GET ${SETTINGS}`]: () => ok(settings),
      [`POST ${LIST}/r1/accept`]: () => {
        current = request({
          status: "awaiting_payment",
          price: 600_000,
          priceReason: "A bigger store",
          canReview: false,
          canAccept: false,
          canDecline: false,
        });
        return ok(current);
      },
    });
    renderWithApp(
      <DesignRequestPage
        requestId="r1"
        back={<a href="/designs">Back</a>}
        accountLink={(id, children) => <a href={`/accounts/${id}`}>{children}</a>}
      />,
    );
    expect(await screen.findByText("Picture deleted")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    const dialog = await screen.findByRole("dialog");
    const price = await within(dialog).findByDisplayValue("5000");
    fireEvent.change(price, { target: { value: "6000" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Accept" }));
    expect(await within(dialog).findByText("Write at least 3 characters.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Why this price"), {
      target: { value: "A bigger store" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Waiting for payment")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Accept" })).not.toBeInTheDocument();
    expect(await requests.find((r) => r.url.endsWith("/accept"))!.json()).toEqual({
      price: 600_000,
      reason: "A bigger store",
    });
  });

  it("releases a private template, and says when a request is gone", async () => {
    let current = request({
      status: "in_progress",
      canReview: false,
      canAccept: false,
      canDecline: false,
      canRelease: true,
    });
    const requests = mockApi({
      [`GET ${LIST}/r1`]: () => ok(current),
      [`GET ${SETTINGS}`]: () => ok(settings),
      [`POST ${LIST}/r1/release`]: () => {
        current = request({
          status: "ready",
          templateKey: "custom-1",
          canReview: false,
          canAccept: false,
          canDecline: false,
        });
        return ok(current);
      },
      [`GET ${LIST}/r2`]: () => apiError(404, "design_request_not_found"),
    });
    const first = renderWithApp(
      <DesignRequestPage
        requestId="r1"
        back={<a href="/designs">Back</a>}
        accountLink={(_, children) => children}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Release the design" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Release" }));
    expect(await within(dialog).findByText("Choose the template made for it.")).toBeInTheDocument();
    expect(requests.some((r) => r.url.endsWith("/release"))).toBe(false);
    first.unmount();

    renderWithApp(
      <DesignRequestPage
        requestId="r2"
        back={<a href="/designs">Back</a>}
        accountLink={(_, children) => children}
      />,
    );
    expect(await screen.findByText(/No such request/)).toBeInTheDocument();
  });

  it("takes a grant back only with a reason, saying the stores that use it keep it", async () => {
    const GRANTS = "/v1/admin/customer-accounts/a1/template-grants";
    const given = {
      templateKey: "custom-1",
      requestId: "r1",
      grantedAt: "2027-01-10T10:00:00.000Z",
      storesUsing: 1,
    };
    const requests = mockApi({
      [`GET ${GRANTS}`]: () => ok({ grants: [given], privateTemplates: ["custom-1"] }),
      [`DELETE ${GRANTS}/custom-1`]: () => ok({ grants: [], privateTemplates: ["custom-1"] }),
    });
    renderWithApp(<AccountGrantsSection accountId="a1" />);
    expect(await screen.findByText("For a design request")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Take back" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/1 of its stores use it: they keep it/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Take back" }));
    expect(await within(dialog).findByText("Write at least 3 characters.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Reason"), {
      target: { value: "Given by mistake" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Take back" }));
    expect(await screen.findByText(/None\. A design released/)).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "DELETE")!.json()).toEqual({
      reason: "Given by mistake",
    });
  });
});
