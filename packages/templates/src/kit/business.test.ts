import { describe, expect, it } from "vitest";
import { addressLine, areaLine, businessPhoneOf, hasContact, hasHours, hoursRows, mapsLinkOf, NO_CONTACT, placesOfAddress, readableNumber, telHref, whatsappHref } from "./business.ts";

const ADDRESS = { governorate: { key: "CAI", name: { en: "Cairo", ar: "القاهرة" } }, area: { key: "3", name: { en: "Maadi", ar: "المعادي" } }, street: "12 Test Street", landmark: null, mapsLink: null };
const week = (open: string[]) => ({ days: Object.fromEntries(["0", "1", "2", "3", "4", "5", "6"].map((day) => [day, open.includes(day) ? [{ from: "10:00", to: "18:00" }] : []])) }) as Parameters<typeof hoursRows>[0];

describe("a business's contact, as it is shown", () => {
  it("takes a map link only as an https link to a known map service's maps", () => {
    expect(mapsLinkOf(" https://maps.app.goo.gl/test1 ")).toBe("https://maps.app.goo.gl/test1");
    for (const link of ["https://www.google.com/maps/place/x", "https://www.google.com.eg/maps/@30,31,12z", "https://google.com/maps?q=30,31", "https://maps.google.com/?q=30,31", "https://goo.gl/maps/test1", "https://maps.apple.com/?ll=30,31", "https://maps.apple/p/test1", "https://www.openstreetmap.org/#map=12/30/31"]) expect(mapsLinkOf(link)).toBe(link);
    // Google's own site leads anywhere: only its maps are a map.
    for (const link of ["https://www.google.com/url?q=https://test-shop.example", "https://sites.google.com/view/maps", "https://goo.gl/test1", "https://www.google.com/mapsy"]) expect(mapsLinkOf(link)).toBeNull();
    for (const link of ["", "http://google.com/maps", "https://notgoogle.com/maps", "https://google.com.test.example/", "https://user:pw@google.com/", "https://google.com:8443/", "https://google.com/a b", `https://google.com/${"x".repeat(500)}`]) expect(mapsLinkOf(link)).toBeNull();
  });

  it("reads a stored address's places from the checkout's list, and none when one is gone", () => {
    expect(placesOfAddress("EG", { governorate: "CAI", area: "3", areaText: null })).toEqual({ governorate: ADDRESS.governorate, area: ADDRESS.area });
    expect(placesOfAddress("EG", { governorate: "CAI", area: "other", areaText: " Test Quarter " })!.area).toEqual({ key: "other", name: { en: "Test Quarter", ar: "Test Quarter" } });
    expect(placesOfAddress("EG", { governorate: "CAI", area: "other", areaText: "" })).toBeNull();
    expect(placesOfAddress("EG", { governorate: "GONE", area: "3", areaText: null })).toBeNull();
    expect(placesOfAddress("EG", { governorate: null, area: null, areaText: null })).toBeNull();
  });

  it("takes a mobile or a landline with its area code, kept one way", () => {
    for (const typed of ["0100 123 4567", "+20 100-123-4567", "00201001234567", "٠١٠٠١٢٣٤٥٦٧"]) expect(businessPhoneOf("EG", typed)).toBe("+201001234567");
    for (const typed of ["02 2735 4433", "(02) 27354433", "+20 2 2735 4433", "+20 (0)2 27354433", "0020227354433", "20227354433", "٠٢٢٧٣٥٤٤٣٣"]) expect(businessPhoneOf("EG", typed), typed).toBe("+20227354433");
    expect(businessPhoneOf("EG", "03 486 4433")).toBe("+2034864433");
    expect(businessPhoneOf("EG", "040 333 4455")).toBe("+20403334455");
    expect(businessPhoneOf("EG", "013 234 5678")).toBe("+20132345678");
    // Two lengths are in use there.
    expect(businessPhoneOf("EG", "057 234 567")).toBe("+2057234567");
    expect(businessPhoneOf("EG", "057 2345 678")).toBe("+20572345678");
  });

  it("refuses a landline of the wrong length, of no area, or with no area code said", () => {
    // 3486 4433 is a Giza number with its 02 left out: read as Alexandria's it would call someone else.
    for (const typed of ["", "12345", "19777", "27354433", "34864433", "02 735 4433", "02 2735 44331", "03 4864 4433", "041 333 4455", "+1 202 555 0123", "call us"]) expect(businessPhoneOf("EG", typed), typed).toBeNull();
    // Another country's rule is `phoneOf`'s.
    expect(businessPhoneOf("AE", "+971501234567")).toBe("+971501234567");
  });

  it("writes a number in groups that keep together", () => {
    const read = (number: string) => readableNumber(number).replaceAll("\u00a0", " ");
    expect(read("+201001234567")).toBe("+20 100 123 4567");
    expect(read("+20227354433")).toBe("+20 2 2735 4433");
    expect(read("+2034864433")).toBe("+20 3 486 4433");
    expect(read("+20403334455")).toBe("+20 40 333 4455");
    expect(read("+2057234567")).toBe("+20 57 23 4567");
    expect(readableNumber("+20227354433")).not.toContain(" ");
    for (const other of ["+971501234567", "01001234567", "12"]) expect(readableNumber(other)).toBe(other);
  });

  it("writes where it is in a line, in the language drawn", () => {
    expect(areaLine(ADDRESS, "en")).toBe("Maadi, Cairo");
    expect(areaLine(ADDRESS, "ar")).toBe("المعادي، القاهرة");
    expect(addressLine({ ...ADDRESS, landmark: "Beside the test pharmacy" }, "en")).toBe("12 Test Street, Beside the test pharmacy, Maadi, Cairo");
    expect(telHref("+201001234567")).toBe("tel:+201001234567");
    expect(whatsappHref("+201001234567")).toBe("https://wa.me/201001234567");
  });

  it("reads a week of hours as a few rows, from Saturday, days with the same hours together", () => {
    expect(hoursRows(week(["0", "1", "2", "3", "4"]), "en")).toEqual([
      { days: "Saturday", spans: [] },
      { days: "Sunday – Thursday", spans: [{ from: "10:00", to: "18:00" }] },
      { days: "Friday", spans: [] },
    ]);
    expect(hoursRows(week(["6", "0"]), "ar")[0]!.days).toBe("السبت – الأحد");
    expect(hasHours(week([]))).toBe(false);
    expect(hasHours(week(["2"]))).toBe(true);
    expect(hasHours(null)).toBe(false);
  });

  it("knows when there is nothing to show", () => {
    expect(hasContact(NO_CONTACT)).toBe(false);
    expect(hasContact(null)).toBe(false);
    expect(hasContact({ ...NO_CONTACT, email: "hello@test-shop-1.example" })).toBe(true);
  });
});
