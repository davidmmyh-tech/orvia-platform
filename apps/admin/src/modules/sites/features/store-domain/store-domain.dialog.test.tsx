import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { OwnDomain } from "../../shared/sites.service";
import { StoreDomainDialog } from "./store-domain.dialog";

const DOMAIN = "/v1/admin/stores/s1/domain";
const none: OwnDomain = { open: true, included: true, waitDays: 7, domain: null };
const waiting: OwnDomain = {
  ...none,
  domain: {
    hostname: "www.example.com",
    status: "unproved",
    problem: "proof_missing",
    inUse: false,
    records: [
      { purpose: "proof", type: "TXT", name: "_orvistra.example.com", host: "_orvistra", value: "orvistra-verify=test", found: false },
      { purpose: "route", type: "CNAME", name: "www.example.com", host: "www", value: "stores.example.com", found: false },
    ],
    forwardFrom: "example.com",
    checkedAt: "2026-01-03T10:00:00.000Z",
    waitsUntil: "2026-01-10T10:00:00.000Z",
    liveAt: null,
  },
};
const open = () => {
  renderWithApp(<StoreDomainDialog storeId="s1" slug="test-store-1" />);
  fireEvent.click(screen.getByRole("button", { name: "Domain: test-store-1" }));
  return screen.findByRole("dialog", { name: "Own domain of test-store-1" });
};

describe("StoreDomainDialog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("connects a domain with a reason, then shows its records", async () => {
    const requests = mockApi({ [`GET ${DOMAIN}`]: () => ok(none), [`PUT ${DOMAIN}`]: () => ok(waiting) });
    const dialog = await open();
    fireEvent.click(await within(dialog).findByRole("button", { name: "Connect" }));
    expect(await within(dialog).findByText("Say why, in at least 3 characters.")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "PUT")).toBe(false);
    fireEvent.change(within(dialog).getByLabelText("Domain"), { target: { value: "example.com" } });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Asked by email" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Connect" }));
    expect(await within(dialog).findByText("orvistra-verify=test")).toBeInTheDocument();
    expect(within(dialog).getByText("The TXT record was not found.")).toBeInTheDocument();
    expect(await requests.find((request) => request.method === "PUT")!.clone().json()).toEqual({ hostname: "example.com", reason: "Asked by email" });
  });

  it("takes one away with a reason, and says why a check failed", async () => {
    const requests = mockApi({ [`GET ${DOMAIN}`]: () => ok(waiting), [`POST ${DOMAIN}/check`]: () => apiError(503, "own_domain_check_failed"), [`POST ${DOMAIN}/remove`]: () => ok(none) });
    const dialog = await open();
    fireEvent.click(await within(dialog).findByRole("button", { name: "Check now" }));
    expect(await within(dialog).findByText(/We couldn't look at your domain just now/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Reason to take it away"), { target: { value: "Not theirs" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Take the domain away" }));
    expect(await within(dialog).findByRole("button", { name: "Connect" })).toBeInTheDocument();
    expect(await requests.find((request) => request.url.endsWith("/remove"))!.clone().json()).toEqual({ reason: "Not theirs" });
  });

  it("says why one cannot be connected", async () => {
    mockApi({ [`GET ${DOMAIN}`]: () => ok({ ...none, included: false }) });
    expect(await within(await open()).findByText("The account's plan does not include an own domain.")).toBeInTheDocument();
  });

  it("offers to try again when it could not be read", async () => {
    mockApi({ [`GET ${DOMAIN}`]: () => apiError(404, "store_not_found") });
    expect(await within(await open()).findByRole("button", { name: "Try again" }, { timeout: 5000 })).toBeInTheDocument();
  });
});
