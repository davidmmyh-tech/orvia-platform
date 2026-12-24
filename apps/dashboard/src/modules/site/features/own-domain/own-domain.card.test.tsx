import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { ConnectedDomain, OwnDomain } from "../../shared/own-domain.service";
import { OwnDomainCard } from "./own-domain.card";

const DOMAIN = "/v1/workspaces/w1/store/domain";
const none: OwnDomain = { open: true, included: true, waitDays: 7, domain: null };
const connected = (extra: Partial<ConnectedDomain> = {}): OwnDomain => ({
  ...none,
  domain: {
    hostname: "www.example.com",
    status: "unproved",
    problem: "proof_missing",
    inUse: false,
    records: [
      {
        purpose: "proof",
        type: "TXT",
        name: "_orvistra.example.com",
        host: "_orvistra",
        value: "orvistra-verify=test",
        found: false,
      },
      {
        purpose: "route",
        type: "CNAME",
        name: "www.example.com",
        host: "www",
        value: "stores.example.com",
        found: true,
      },
    ],
    forwardFrom: "example.com",
    checkedAt: "2026-01-03T10:00:00.000Z",
    waitsUntil: "2026-01-10T10:00:00.000Z",
    liveAt: null,
    ...extra,
  },
});
const live = connected({ status: "live", problem: null, inUse: true, waitsUntil: null });
const show = (canEdit = true) =>
  renderWithApp(
    <OwnDomainCard
      workspaceId="w1"
      canEdit={canEdit}
      plansLink={canEdit ? (label) => <a href="/billing">{label}</a> : undefined}
    />,
  );

describe("OwnDomainCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("connects a domain and shows the two records, which copy letter for letter", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const requests = mockApi({
      [`GET ${DOMAIN}`]: () => ok(none),
      [`PUT ${DOMAIN}`]: () => ok(connected()),
    });
    show();
    fireEvent.change(await screen.findByLabelText("Domain name"), {
      target: { value: " example.com " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Connect the domain" }));
    expect(await screen.findByText("Waiting for your records")).toBeInTheDocument();
    expect(
      await requests
        .find((request) => request.method === "PUT")!
        .clone()
        .json(),
    ).toEqual({ hostname: "example.com" });
    const [proof, route] = screen.getAllByRole("listitem");
    expect(within(proof!).getByText("Not seen yet")).toBeInTheDocument();
    expect(within(route!).getByText("Found")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy the TXT record's value" }));
    expect(await screen.findByText("Copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("orvistra-verify=test");
    expect(screen.getByRole("heading", { name: "Send example.com there too" })).toBeInTheDocument();
  });

  it("says under the field why a domain is refused, and keeps what was typed", async () => {
    let answer: () => { status: number; body?: unknown } = () => ({
      status: 400,
      body: {
        errorCode: "validation_failed",
        message: "validation_failed",
        requestId: "test-request-1",
        details: [{ field: "hostname", rule: "reserved" }],
      },
    });
    mockApi({ [`GET ${DOMAIN}`]: () => ok(none), [`PUT ${DOMAIN}`]: () => answer() });
    show();
    const field = await screen.findByLabelText("Domain name");
    fireEvent.click(screen.getByRole("button", { name: "Connect the domain" }));
    expect(await screen.findByText("Fill this in.")).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "stores.example" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect the domain" }));
    expect(
      await screen.findByText("This domain belongs to Orvistra. Use a domain you own."),
    ).toBeInTheDocument();
    expect(field).toHaveValue("stores.example");
    answer = () => apiError(409, "own_domain_taken");
    fireEvent.click(screen.getByRole("button", { name: "Connect the domain" }));
    expect(
      await screen.findByText(/Another store on Orvistra already uses this domain/),
    ).toBeInTheDocument();
  });

  it("checks now, and says when it could not look", async () => {
    let fail = true;
    mockApi({
      [`GET ${DOMAIN}`]: () => ok(connected()),
      [`POST ${DOMAIN}/check`]: () => (fail ? apiError(503, "own_domain_check_failed") : ok(live)),
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't look at your domain just now.",
    );
    fail = false;
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));
    expect(await screen.findByRole("link", { name: "www.example.com" })).toHaveAttribute(
      "href",
      "https://www.example.com",
    );
    // Live: nothing left to add or to look for.
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check now" })).not.toBeInTheDocument();
  });

  it("removes it after a confirmation", async () => {
    mockApi({ [`GET ${DOMAIN}`]: () => ok(live), [`DELETE ${DOMAIN}`]: () => ok(none) });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Remove the domain" }));
    const dialog = await screen.findByRole("dialog", { name: "Remove www.example.com?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove the domain" }));
    expect(await screen.findByRole("button", { name: "Connect the domain" })).toBeInTheDocument();
  });

  it.each([
    [
      "being secured",
      connected({ status: "connecting", problem: "securing" }),
      /preparing the domain's security certificate/,
    ],
    [
      "not reached",
      connected({ status: "connecting", problem: "not_pointing" }),
      /Visitors don't reach your store by it yet/,
    ],
    [
      "stopped",
      connected({ status: "stopped", problem: "not_pointing", waitsUntil: null }),
      /in 7 days, so we stopped looking/,
    ],
    ["taken", connected({ problem: "taken" }), /already proved this domain/],
    [
      "out of the plan",
      connected({ status: "live", problem: null }),
      /your plan no longer includes it/,
    ],
  ])("says where it stands: %s", async (_, answer, text) => {
    mockApi({ [`GET ${DOMAIN}`]: () => ok(answer) });
    show();
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("says why none can be connected: closed, not in the plan, a member", async () => {
    mockApi({ [`GET ${DOMAIN}`]: () => ok({ ...none, open: false }) });
    const closed = show();
    expect(
      await screen.findByText("Connecting your own domain isn't open yet."),
    ).toBeInTheDocument();
    closed.unmount();
    mockApi({ [`GET ${DOMAIN}`]: () => ok({ ...none, included: false }) });
    const plan = show();
    expect(await screen.findByRole("link", { name: "See the plans" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    plan.unmount();
    mockApi({ [`GET ${DOMAIN}`]: () => ok(none) });
    show(false);
    expect(await screen.findByText(/owner and admins can connect one/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("offers to try again when it could not be read", async () => {
    let fail = true;
    mockApi({ [`GET ${DOMAIN}`]: () => (fail ? apiError(403, "sites_closed") : ok(none)) });
    show();
    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 5000 });
    fail = false;
    fireEvent.click(retry);
    expect(await screen.findByRole("button", { name: "Connect the domain" })).toBeInTheDocument();
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${DOMAIN}`]: () => ok(connected()) });
    show();
    expect(await screen.findByRole("region", { name: "الدومين بتاعك" })).toBeInTheDocument();
    expect(await screen.findByText("مستنيين السجلات")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "افحص دلوقتي" })).toBeInTheDocument();
  });
});
