import { describe, expect, it } from "vitest";
import { detailsSchema, detailsValues, hasAddress, toDetailsBody } from "./business-details.schema";

const schema = detailsSchema("EG");
const EMPTY = detailsValues(undefined);
const ADDRESS = { governorate: "CAI", area: "3", areaText: "", city: "", line: "12 Test Street" };
const problems = (values: object) => {
  const read = schema.safeParse({ ...EMPTY, ...values });
  return read.success ? [] : read.error.issues.map((issue) => [issue.path.join("."), issue.message]);
};

describe("the business details form's rules", () => {
  it("takes nothing at all: every detail is optional", () => {
    expect(problems({})).toEqual([]);
    expect(toDetailsBody(EMPTY)).toEqual({ phone: null, whatsapp: null, email: null, address: null, hours: null, showAddress: false });
  });

  it("checks a phone, a WhatsApp number and an email the way the API reads them", () => {
    expect(problems({ phone: "12345", whatsapp: "0221234567", email: "nobody" })).toEqual([
      ["phone", "brief.details.phone.invalid"],
      ["whatsapp", "brief.details.whatsapp.invalid"],
      ["email", "validation.email"],
    ]);
    // A landline is a phone, with its area code; never a WhatsApp number.
    for (const phone of ["02 2735 4433", "+20 3 486 4433", "2735 4433"]) expect(problems({ phone })).toEqual(phone.startsWith("2") ? [["phone", "brief.details.phone.invalid"]] : []);
    expect(problems({ phone: "0100 123 4567", whatsapp: "+201112223334", email: "hello@test-shop-1.example" })).toEqual([]);
  });

  it("takes an address whole or not at all, from the checkout's places", () => {
    expect(problems({ address: ADDRESS })).toEqual([]);
    expect(problems({ address: { ...ADDRESS, line: "" } })).toEqual([["address.line", "validation.required"]]);
    expect(problems({ address: { ...ADDRESS, area: "" } })).toEqual([["address.area", "validation.required"]]);
    expect(problems({ address: { ...ADDRESS, area: "other" } })).toEqual([["address.areaText", "validation.required"]]);
    // A landmark or a map link alone is an address begun: the rest is asked for.
    expect(problems({ landmark: "Beside the test pharmacy" }).map(([path]) => path)).toEqual(expect.arrayContaining(["address.line", "address.governorate"]));
    expect(hasAddress(EMPTY)).toBe(false);
    expect(hasAddress({ ...EMPTY, mapsLink: "https://maps.app.goo.gl/test1" })).toBe(true);
  });

  it("takes a map link only from a known map service, over https", () => {
    expect(problems({ address: ADDRESS, mapsLink: "https://maps.app.goo.gl/test1" })).toEqual([]);
    expect(problems({ address: ADDRESS, mapsLink: "https://example.test/map" })).toEqual([["mapsLink", "brief.details.mapsLink.invalid"]]);
    expect(problems({ address: ADDRESS, mapsLink: "http://maps.app.goo.gl/test1" })).toEqual([["mapsLink", "brief.details.mapsLink.invalid"]]);
  });

  it("shows an address only when there is one", () => {
    expect(problems({ showAddress: true })).toEqual([["showAddress", "brief.details.showAddress.needsAddress"]]);
    expect(problems({ address: ADDRESS, showAddress: true })).toEqual([]);
  });

  it("says a day's problem under that day", () => {
    expect(problems({ hours: { days: { ...EMPTY.hours.days, "0": [{ from: "18:00", to: "10:00" }] } } })).toEqual([["hours.days.0", "ui.hours.error.ends_before_start"]]);
  });

  it("opens on what is saved and sends it back the same", () => {
    const saved = {
      phone: "+201001234567",
      whatsapp: null,
      email: "hello@test-shop-1.example",
      address: { governorate: "CAI", area: "other", areaText: "Test Quarter", street: "12 Test Street", landmark: "Beside the test pharmacy", mapsLink: "https://maps.app.goo.gl/test1" },
      hours: { days: { "0": [{ from: "10:00", to: "18:00" }], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } },
      showAddress: true,
      canEdit: true,
      updatedAt: "2026-12-26T10:00:00.000Z",
    };
    const values = detailsValues(saved);
    expect(values).toMatchObject({ phone: "+201001234567", whatsapp: "", address: { governorate: "CAI", area: "other", areaText: "Test Quarter", line: "12 Test Street" }, landmark: "Beside the test pharmacy", showAddress: true });
    expect(problems(values)).toEqual([]);
    expect(toDetailsBody(values)).toEqual({ phone: saved.phone, whatsapp: null, email: saved.email, address: saved.address, hours: saved.hours, showAddress: true });
    // A week with no day open is sent as no hours.
    expect(toDetailsBody({ ...values, hours: EMPTY.hours }).hours).toBeNull();
  });
});
