import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { DesignRequest } from "../../shared/designs.service";
import { DesignPage } from "./design.page";

const BASE = "/v1/workspaces/w1/design-requests";
const request = (over: Partial<DesignRequest> = {}): DesignRequest => ({
  id: "r1",
  status: "submitted",
  statusSince: "2027-01-10T10:00:00.000Z",
  pages: ["home"],
  notes: "A calm shop.",
  price: null,
  paidWith: null,
  declineReason: null,
  templateKey: null,
  changes: null,
  changesAt: null,
  createdAt: "2027-01-10T10:00:00.000Z",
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
      pictureRemoved: false,
    },
  ],
  ...over,
});
const designs = (over: Record<string, unknown> = {}) => ({
  open: true,
  freeDesigns: 0,
  paymentsOpen: true,
  simulated: true,
  requests: [],
  ...over,
});
const mock = (over: Parameters<typeof mockApi>[0] = {}) =>
  mockApi({ [`GET ${BASE}`]: () => ok(designs()), ...over });
const open = () =>
  renderWithApp(
    <DesignPage
      workspaceId="w1"
      back={(label) => <a href="/website">{label}</a>}
      templatesLink={(label) => <a href="/templates">{label}</a>}
      receiptLink={(id, label) => <a href={`/receipts/${id}`}>{label}</a>}
    />,
  );

/** docs/features/sites/custom-designs.md */
describe("a store's custom design", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends a request with its references, one edited at a time", async () => {
    let list = designs();
    const requests = mock({
      [`GET ${BASE}`]: () => ok(list),
      [`POST ${BASE}`]: () => {
        list = designs({ requests: [request()] });
        return { status: 201, body: { data: request() } };
      },
    });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Send the request" }));
    expect(await screen.findByText("Add at least one reference.")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Home page"));
    fireEvent.click(screen.getByRole("button", { name: "Add a reference" }));
    // A reference needs a link or a picture, and what is liked about it.
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByText("Add a link, a picture or both.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Link"), { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(
      await screen.findByText("Type a full link, like https://example.com."),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Link"), {
      target: { value: "https://example.com/inspiration" },
    });
    fireEvent.change(screen.getByLabelText("What you like about it"), {
      target: { value: "The large pictures." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByText("Reference 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send the request" }));
    expect(await screen.findByText(/We have your request/)).toBeInTheDocument();
    expect(await requests.find((r) => r.method === "POST")!.json()).toEqual({
      pages: ["home"],
      notes: "",
      references: [{ url: "https://example.com/inspiration", note: "The large pictures." }],
    });
  });

  it("takes a just-added reference away on Cancel", async () => {
    mock();
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Add a reference" }));
    expect(screen.getByLabelText("Link")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Reference 1")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Link")).not.toBeInTheDocument();
  });

  it("asks for payment at the accepted price, and pays with the simulator at once", async () => {
    const waiting = request({
      status: "awaiting_payment",
      price: 500_000,
      paidWith: "payment",
      payBy: "2027-01-17T10:00:00.000Z",
    });
    const working: DesignRequest = { ...waiting, status: "in_progress", canCancel: false, paymentId: "p1" };
    let current = waiting;
    mock({
      [`GET ${BASE}`]: () => ok(designs({ requests: [current] })),
      [`POST ${BASE}/r1/pay`]: () => {
        current = working;
        return ok({ status: "succeeded", paymentId: "p1", checkoutUrl: null, request: working });
      },
    });
    open();
    expect(await screen.findByText("Waiting for payment")).toBeInTheDocument();
    expect(screen.getByText(/Payments are in test mode/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Pay / }));
    expect(await screen.findByText("Being designed")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See the receipt" })).toHaveAttribute(
      "href",
      "/receipts/p1",
    );
    expect(screen.queryByRole("button", { name: "Cancel the request" })).not.toBeInTheDocument();
  });

  it("offers the templates and the one round of changes when the design is ready", async () => {
    const ready = request({
      status: "ready",
      templateKey: "custom-1",
      deliverBy: "2027-01-24T10:00:00.000Z",
      canCancel: false,
      canAskChanges: true,
    });
    const changing: DesignRequest = {
      ...ready,
      status: "changes_requested",
      changes: "A larger logo.",
      canAskChanges: false,
    };
    let current = ready;
    const requests = mock({
      [`GET ${BASE}`]: () => ok(designs({ requests: [current] })),
      [`POST ${BASE}/r1/changes`]: () => {
        current = changing;
        return ok(changing);
      },
    });
    open();
    expect(await screen.findByRole("link", { name: "Open your templates" })).toHaveAttribute(
      "href",
      "/templates",
    );
    fireEvent.click(screen.getByRole("button", { name: "Ask for changes" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("What to change"), {
      target: { value: "A larger logo." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send the changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Changes being made")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask for changes" })).not.toBeInTheDocument();
    expect(await requests.find((r) => r.url.endsWith("/changes"))!.json()).toEqual({
      changes: "A larger logo.",
      references: [],
    });
  });

  it("cancels before work starts after a confirmation, and lists the ended request", async () => {
    const cancelled = request({
      status: "cancelled",
      endedAt: "2027-01-11T10:00:00.000Z",
      canCancel: false,
    });
    let current = request();
    mock({
      [`GET ${BASE}`]: () => ok(designs({ requests: [current] })),
      [`POST ${BASE}/r1/cancel`]: () => {
        current = cancelled;
        return ok(cancelled);
      },
    });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel the request" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel the request" }));
    expect(await screen.findByRole("heading", { name: "Earlier requests" })).toBeInTheDocument();
    expect(screen.getByText("Cancelled")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send the request" })).toBeInTheDocument();
  });

  it("says a declined request's reason, free designs left, and when requests are closed", async () => {
    mock({
      [`GET ${BASE}`]: () =>
        ok(
          designs({
            open: false,
            freeDesigns: 1,
            requests: [
              request({
                status: "declined",
                declineReason: "Essential does this.",
                endedAt: "2027-01-11T10:00:00.000Z",
              }),
            ],
          }),
        ),
    });
    open();
    expect(await screen.findByText("Essential does this.")).toBeInTheDocument();
    expect(screen.getByText(/Free designs you have: 1/)).toBeInTheDocument();
    expect(screen.getByText(/Asking for a design isn't open right now/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send the request" })).not.toBeInTheDocument();
  });

  it("says a member may not ask, and offers a retry when the read fails", async () => {
    mock({ [`GET ${BASE}`]: () => apiError(403, "forbidden") });
    const first = open();
    expect(
      await screen.findByText("The account's owner and admins ask for a design."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
    first.unmount();

    let fails = true;
    mock({ [`GET ${BASE}`]: () => (fails ? apiError(409, "conflict") : ok(designs())) });
    open();
    expect(await screen.findByText(/We couldn't load your design requests/)).toBeInTheDocument();
    fails = false;
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("button", { name: "Send the request" })).toBeInTheDocument();
  });
});
