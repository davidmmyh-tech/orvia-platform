import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { OpenPart } from "./use-brief";
import { BusinessDetailsSection } from "./business-details.section";

const URL = "/v1/workspaces/w1/business-details";
const none = { phone: null, whatsapp: null, email: null, address: null, hours: null, showAddress: false, canEdit: true, updatedAt: null };
const filled = {
  ...none,
  phone: "+201001234567",
  whatsapp: "+201112223334",
  email: "hello@test-shop-1.example",
  address: { governorate: "CAI", area: "3", areaText: null, street: "12 Test Street", landmark: "Beside the test pharmacy", mapsLink: "https://maps.app.goo.gl/test1" },
  hours: { days: { "0": [{ from: "10:00", to: "18:00" }], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } },
  updatedAt: "2026-12-26T10:00:00.000Z",
};

/** The section as the brief page holds it: the page says which part is open. */
function Held({ start = null }: { start?: OpenPart }) {
  const [open, setOpen] = useState<OpenPart>(start);
  return <BusinessDetailsSection workspaceId="w1" open={open} setOpen={setOpen} />;
}
const card = () => within(screen.getByRole("region", { name: "Business details" }));
/** Picks from a list the way a keyboard does (Radix selects do not open on a jsdom click). */
async function choose(label: string, option: string) {
  fireEvent.keyDown(card().getByRole("combobox", { name: label }), { key: "ArrowDown" });
  fireEvent.keyDown(await screen.findByRole("option", { name: option }), { key: "Enter" });
}

describe("BusinessDetailsSection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a loader, then a failure with a way to try again, then that nothing is added and what to do", async () => {
    let reply = () => apiError(500, "internal_error");
    mockApi({ [`GET ${URL}`]: () => reply() });
    renderWithApp(<Held />);
    expect(card().getByRole("status")).toBeInTheDocument();
    expect(await card().findByText(/We couldn't open your business details\./, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(card().queryByRole("button", { name: "Edit Business details" })).not.toBeInTheDocument();
    reply = () => ok(none);
    fireEvent.click(card().getByRole("button", { name: "Try again" }));
    expect(await card().findByText(/Nothing added yet\. Add a phone/)).toBeInTheDocument();
    expect(card().getByRole("button", { name: "Edit Business details" })).toBeEnabled();
  });

  it("shows a member what is saved, the private address too, with nothing to change", async () => {
    mockApi({ [`GET ${URL}`]: () => ok({ ...filled, canEdit: false }) });
    renderWithApp(<Held />);
    expect(await card().findByText("+20 100 123 4567")).toBeInTheDocument();
    expect(card().getByText("hello@test-shop-1.example")).toBeInTheDocument();
    expect(card().getByText("12 Test Street, Beside the test pharmacy, Maadi, Cairo")).toBeInTheDocument();
    expect(card().getByText("Private")).toBeInTheDocument();
    expect(card().getByRole("link", { name: "Open the map" })).toHaveAttribute("href", "https://maps.app.goo.gl/test1");
    expect(card().getByText("10:00 – 18:00")).toBeInTheDocument();
    expect(card().queryByRole("button", { name: "Edit Business details" })).not.toBeInTheDocument();
  });

  it("says nothing is added to a member, and who can add it", async () => {
    mockApi({ [`GET ${URL}`]: () => ok({ ...none, canEdit: false }) });
    renderWithApp(<Held />);
    expect(await card().findByText("Nothing added yet. The account's owner and admins can add them.")).toBeInTheDocument();
  });

  it("is edited as one form that says what is public, checks before sending and saves the details whole", async () => {
    let saved: object = none;
    const requests = mockApi({
      [`GET ${URL}`]: () => ok(saved),
      [`PUT ${URL}`]: async (request) => {
        const body = (await request.json()) as { showAddress: boolean };
        saved = { ...filled, hours: null, showAddress: body.showAddress };
        return ok(saved);
      },
    });
    renderWithApp(<Held />);
    fireEvent.click(await card().findByRole("button", { name: "Edit Business details" }));
    expect(card().getByText(/Your phone, WhatsApp number and email are public once you add them/)).toBeInTheDocument();
    // The address is private unless the person says otherwise, and says who sees it.
    const show = card().getByRole("switch", { name: "Show the address to shoppers" });
    expect(show).not.toBeChecked();
    expect(show).toHaveAccessibleDescription(/Off: only the people of this workspace see it/);

    fireEvent.change(card().getByLabelText("Phone"), { target: { value: "12345" } });
    fireEvent.change(card().getByLabelText("Map link"), { target: { value: "https://example.test/map" } });
    fireEvent.click(show);
    fireEvent.click(card().getByRole("button", { name: "Save" }));
    expect(await card().findByText("Enter an Egyptian mobile, or a landline with its area code, like 02 2345 6789.")).toBeInTheDocument();
    expect(card().getByText("Paste a link from Google Maps, Apple Maps or OpenStreetMap, starting with https://.")).toBeInTheDocument();
    expect(requests.filter((request) => request.method === "PUT")).toHaveLength(0);

    fireEvent.change(card().getByLabelText("Phone"), { target: { value: "0100 123 4567" } });
    fireEvent.change(card().getByLabelText("WhatsApp number"), { target: { value: "0111 222 3334" } });
    fireEvent.change(card().getByLabelText("Email"), { target: { value: "hello@test-shop-1.example" } });
    await choose("Governorate", "Cairo");
    await choose("Area", "Maadi");
    fireEvent.change(card().getByLabelText("Street and building"), { target: { value: "12 Test Street" } });
    fireEvent.change(card().getByLabelText("Landmark"), { target: { value: "Beside the test pharmacy" } });
    fireEvent.change(card().getByLabelText("Map link"), { target: { value: "https://maps.app.goo.gl/test1" } });
    expect(show).toHaveAccessibleDescription(/On: your address is on your store's contact page and footer/);
    fireEvent.click(card().getByRole("button", { name: "Save" }));

    expect(await card().findByText("Shown to shoppers")).toBeInTheDocument();
    const sent = requests.find((request) => request.method === "PUT")!;
    expect(await sent.json()).toEqual({
      phone: "0100 123 4567",
      whatsapp: "0111 222 3334",
      email: "hello@test-shop-1.example",
      address: { governorate: "CAI", area: "3", areaText: null, street: "12 Test Street", landmark: "Beside the test pharmacy", mapsLink: "https://maps.app.goo.gl/test1" },
      hours: null,
      showAddress: true,
    });
    // The form closed on the saved summary.
    expect(card().queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    expect(card().getByRole("button", { name: "Edit Business details" })).toBeEnabled();
  });

  it("cannot show an address that is not there, takes an address away whole, and keeps what was typed when the save fails", async () => {
    const requests = mockApi({ [`GET ${URL}`]: () => ok({ ...filled, showAddress: true }), [`PUT ${URL}`]: () => apiError(403, "workspace_locked") });
    renderWithApp(<Held />);
    fireEvent.click(await card().findByRole("button", { name: "Edit Business details" }));
    fireEvent.click(card().getByRole("button", { name: "Remove the address" }));
    expect(card().getByLabelText("Street and building")).toHaveValue("");
    const show = card().getByRole("switch", { name: "Show the address to shoppers" });
    expect(show).not.toBeChecked();
    fireEvent.click(show);
    fireEvent.click(card().getByRole("button", { name: "Save" }));
    expect(await card().findByText("Add an address first, or switch this off.")).toBeInTheDocument();
    fireEvent.click(show);
    fireEvent.click(card().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.filter((request) => request.method === "PUT")).toHaveLength(1));
    expect(await requests.find((request) => request.method === "PUT")!.json()).toMatchObject({ address: null, showAddress: false, phone: "+201001234567" });
    // Refused: said on the form, which stays open with what was typed.
    expect(await card().findByText(/This workspace is locked/)).toBeInTheDocument();
    expect(card().getByLabelText("Phone")).toHaveValue("+201001234567");
    // Cancel puts the summary back as saved.
    fireEvent.click(card().getByRole("button", { name: "Cancel" }));
    expect(card().getByText("Shown to shoppers")).toBeInTheDocument();
  });

  it("says what the API refused about the address or the hours, though no one input holds it", async () => {
    const refused = { status: 400, body: { errorCode: "validation_failed", message: "Validation failed", requestId: "test-request-1", details: [{ field: "address.street", rule: "required" }, { field: "hours", rule: "invalid" }] } };
    mockApi({ [`GET ${URL}`]: () => ok(filled), [`PUT ${URL}`]: () => refused });
    renderWithApp(<Held />);
    fireEvent.click(await card().findByRole("button", { name: "Edit Business details" }));
    fireEvent.click(card().getByRole("button", { name: "Save" }));
    await waitFor(() => expect(card().getAllByRole("alert")).toHaveLength(2));
    expect(card().getByLabelText("Street and building")).toHaveValue("12 Test Street");
  });

  it("waits its turn: it cannot be opened while another part of the page is open", async () => {
    mockApi({ [`GET ${URL}`]: () => ok(filled) });
    renderWithApp(<Held start="business" />);
    expect(await card().findByRole("button", { name: "Edit Business details" })).toBeDisabled();
  });

  it("reads in Egyptian Arabic, right to left, with the places' Arabic names", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${URL}`]: () => ok(filled) });
    renderWithApp(<Held />);
    const region = within(await screen.findByRole("region", { name: "بيانات النشاط" }));
    expect(await region.findByText("12 Test Street، Beside the test pharmacy، المعادي، القاهرة")).toBeInTheDocument();
    expect(region.getByText("خاص")).toBeInTheDocument();
    fireEvent.click(region.getByRole("button", { name: /بيانات النشاط/ }));
    expect(region.getByRole("switch", { name: "اظهر العنوان للمتسوقين" })).not.toBeChecked();
    expect(region.getByText(/عنوانك بيفضل خاص لحد ما تختار تظهره/)).toBeInTheDocument();
  });
});
