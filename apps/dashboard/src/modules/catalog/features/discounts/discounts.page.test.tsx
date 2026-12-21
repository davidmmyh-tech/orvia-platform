import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { Discount, Discounts } from "../../shared/discounts.service";
import { DiscountsPage } from "./discounts.page";

const BASE = "/v1/workspaces/w1/discounts";
const code: Discount = { id: "d1", kind: "code", code: "SAVE10", name: { en: "", ar: "" }, valueKind: "percent", value: 10, target: "order", products: [], minimumSubtotal: 50000, usageLimit: 20, used: 3, oncePerShopper: false, startsAt: "2027-01-01T00:00:00.000Z", endsAt: null, endedAt: null, startsOn: "2027-01-01", days: null, state: "active" };
const list = (items: Discount[], more: Partial<Discounts> = {}): Discounts => ({ items, currency: "EGP", minorUnits: 2, today: "2027-01-05", canAdd: true, ...more });
const show = () => renderWithApp(<DiscountsPage workspaceId="w1" />);

describe("DiscountsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows rows loading, then a failure with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : ok(list([code]))) });
    show();
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(await screen.findByText(/We couldn't load your discounts\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("SAVE10")).toBeInTheDocument();
  });

  it("says there are none yet, with the way to add one", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(list([])) });
    show();
    expect(await screen.findByText(/No discounts yet\./)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add a discount" })).toHaveLength(2);
  });

  it("lists a discount with what it takes off, its uses and its state, and ends it", async () => {
    let ended = false;
    const requests = mockApi({ [`GET ${BASE}`]: () => ok(list([ended ? { ...code, state: "ended", endedAt: "2027-01-05T10:00:00.000Z" } : code])), [`POST ${BASE}/d1/end`]: () => ((ended = true), ok({ ...code, state: "ended" }, 201)) });
    show();
    const row = (await screen.findByText("SAVE10")).closest("tr")!;
    expect(within(row).getByText("10%")).toBeInTheDocument();
    expect(within(row).getByText(/orders of .*500\.00 or more/)).toBeInTheDocument();
    expect(within(row).getByText("3 of 20")).toBeInTheDocument();
    expect(within(row).getByText("Running")).toBeInTheDocument();
    fireEvent.click(within(row).getByRole("button", { name: "End SAVE10 now" }));
    expect(await screen.findByText("Ended")).toBeInTheDocument();
    expect(requests.some((request) => request.method === "POST" && request.url.endsWith("/d1/end"))).toBe(true);
    expect(screen.queryByRole("button", { name: "Edit SAVE10" })).not.toBeInTheDocument();
  });

  it("refuses more when the store has as many as it keeps", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(list([code], { canAdd: false })) });
    show();
    expect(await screen.findByText(/as many discounts as it can keep/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a discount" })).toBeDisabled();
  });

  it("adds a code, and puts a code another discount has under its field", async () => {
    let taken = true;
    const requests = mockApi({
      [`GET ${BASE}`]: () => ok(list([])),
      [`POST ${BASE}`]: () => (taken ? { status: 409, body: { errorCode: "discount_code_taken", message: "taken", requestId: "r1", details: [{ field: "code", rule: "taken" }] } } : ok(code, 201)),
    });
    show();
    fireEvent.click((await screen.findAllByRole("button", { name: "Add a discount" }))[0]!);
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Code"), { target: { value: "save10" } });
    fireEvent.change(within(dialog).getByLabelText("How much"), { target: { value: "10" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save discount" }));
    expect(await within(dialog).findByText("Another discount of your store has this code. Choose another one.")).toBeInTheDocument();
    taken = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Save discount" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const sent = requests.filter((request) => request.method === "POST").at(-1)!;
    expect(await sent.json()).toEqual({ kind: "code", code: "SAVE10", name: { en: "", ar: "" }, valueKind: "percent", value: 10, target: "order", oncePerShopper: false });
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => ok(list([code])) });
    show();
    expect(await screen.findByText("SAVE10")).toBeInTheDocument();
    expect(screen.getByText("شغّال")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
  });
});
