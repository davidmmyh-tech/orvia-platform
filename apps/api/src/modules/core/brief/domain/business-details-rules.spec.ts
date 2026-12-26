import { compileBrief } from "./brief-compiler";
import { changedFields, contactLines, NO_DETAILS, publicContact, readDetails, type StoredDetails } from "./business-details-rules";

const ADDRESS = { governorate: "CAI", area: "3", street: "12 Test Street", landmark: "Beside the test pharmacy", mapsLink: "https://maps.app.goo.gl/test1" };
const WEEK = { days: { "0": [{ from: "10:00", to: "18:00" }], "1": [{ from: "10:00", to: "18:00" }], "2": [], "3": [], "4": [], "5": [], "6": [] } };
const valueOf = (input: Parameters<typeof readDetails>[0]): StoredDetails => {
  const read = readDetails(input);
  if ("problems" in read) throw new Error(JSON.stringify(read.problems));
  return read.value;
};
const problemsOf = (input: Parameters<typeof readDetails>[0]) => {
  const read = readDetails(input);
  return "problems" in read ? read.problems : [];
};

/** docs/features/business-details.md */
describe("a business's details", () => {
  it("keeps a phone and a WhatsApp number as the store's order number is kept, and an email in lower case", () => {
    expect(valueOf({ phone: "0100 123 4567", whatsapp: "+20 111 222 3334", email: " Hello@Test-Shop-1.example " })).toMatchObject({ phone: "+201001234567", whatsapp: "+201112223334", email: "hello@test-shop-1.example", showAddress: false });
    // Arabic digits are read too; empty clears.
    expect(valueOf({ phone: "٠١٠٠١٢٣٤٥٦٧", whatsapp: "  ", email: "" })).toMatchObject({ phone: "+201001234567", whatsapp: null, email: null });
    // A landline is a phone, never a WhatsApp number.
    expect(valueOf({ phone: "02 2735 4433" })).toMatchObject({ phone: "+20227354433" });
    expect(problemsOf({ phone: "2735 4433", whatsapp: "02 2735 4433" })).toEqual([{ field: "phone", rule: "invalid" }, { field: "whatsapp", rule: "invalid" }]);
    expect(problemsOf({ phone: "12345", whatsapp: "not a number", email: "nobody" })).toEqual([{ field: "phone", rule: "invalid" }, { field: "whatsapp", rule: "invalid" }, { field: "email", rule: "invalid" }]);
  });

  it("takes one address from the checkout's own places, whole or not at all", () => {
    expect(valueOf({ address: ADDRESS })).toMatchObject({ governorate: "CAI", area: "3", areaText: null, street: "12 Test Street", landmark: "Beside the test pharmacy", mapsLink: "https://maps.app.goo.gl/test1" });
    expect(valueOf({ address: { ...ADDRESS, area: "other", areaText: "Test Quarter" } })).toMatchObject({ area: "other", areaText: "Test Quarter" });
    expect(valueOf({ address: null })).toEqual(NO_DETAILS);
    expect(problemsOf({ address: { governorate: "XXX", area: "3", street: "" } })).toEqual([{ field: "address.street", rule: "required" }, { field: "address.governorate", rule: "unknown" }]);
    expect(problemsOf({ address: { ...ADDRESS, area: "99999" } })).toEqual([{ field: "address.area", rule: "unknown" }]);
    expect(problemsOf({ address: { ...ADDRESS, area: "other" } })).toEqual([{ field: "address.areaText", rule: "required" }]);
    expect(problemsOf({ address: { ...ADDRESS, landmark: "x".repeat(121) } })).toEqual([{ field: "address.landmark", rule: "too_long" }]);
  });

  it("takes a map link only as an https link to a known map service", () => {
    for (const link of ["https://maps.app.goo.gl/test1", "https://www.google.com/maps/place/x", "https://maps.apple.com/?q=x", "https://www.openstreetmap.org/#map=1/2/3"]) expect(valueOf({ address: { ...ADDRESS, mapsLink: link } }).mapsLink).toBe(new URL(link).toString());
    for (const link of ["http://maps.app.goo.gl/test1", "https://example.com/maps", "https://google.com.evil.example/maps", "javascript:alert(1)", "maps"]) expect(problemsOf({ address: { ...ADDRESS, mapsLink: link } })).toEqual([{ field: "address.mapsLink", rule: "not_a_map" }]);
  });

  it("keeps hours in a week's shape, and a week with no day open as none", () => {
    expect(valueOf({ hours: WEEK }).hours).toEqual(WEEK);
    expect(valueOf({ hours: { days: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } } }).hours).toBeNull();
    expect(problemsOf({ hours: { days: { "0": [{ from: "18:00", to: "10:00" }] } } })).toEqual([{ field: "hours", rule: "invalid" }]);
  });

  it("the address is private until it is shown, and cannot be shown while there is none", () => {
    const typed = valueOf({ phone: "01001234567", whatsapp: "01112223334", email: "hello@test-shop-1.example", address: ADDRESS, hours: WEEK });
    expect(typed.showAddress).toBe(false);
    // Off: nothing of the address is public, not its area and not its map. The rest is.
    expect(publicContact(typed)).toEqual({ phone: "+201001234567", whatsapp: "+201112223334", email: "hello@test-shop-1.example", address: null, hours: WEEK });
    const shown = publicContact(valueOf({ address: ADDRESS, showAddress: true }));
    expect(shown.address).toEqual({ governorate: { key: "CAI", name: { en: "Cairo", ar: "القاهرة" } }, area: { key: "3", name: { en: "Maadi", ar: "المعادي" } }, street: "12 Test Street", landmark: "Beside the test pharmacy", mapsLink: "https://maps.app.goo.gl/test1" });
    expect(problemsOf({ showAddress: true })).toEqual([{ field: "showAddress", rule: "needs_address" }]);
    expect(publicContact(null)).toEqual({ phone: null, whatsapp: null, email: null, address: null, hours: null });
    // A place that left the list is not shown.
    expect(publicContact({ ...typed, showAddress: true, governorate: "GONE" }).address).toBeNull();
  });

  it("an audit event names what changed, never a value", () => {
    const before = valueOf({ phone: "01001234567", address: ADDRESS });
    const after = valueOf({ phone: "01001234568", address: { ...ADDRESS, street: "14 Test Street" }, hours: WEEK, showAddress: true });
    expect(changedFields(before, after)).toEqual(["phone", "address", "hours", "showAddress"]);
    expect(changedFields(before, before)).toEqual([]);
    expect(JSON.stringify(changedFields(before, after))).not.toMatch(/0100|Test Street/);
  });

  it("the team reads only the public contact, as a short block of the brief", () => {
    const sections = { business: null, audience: null, voice: null, goals: null, channels: null, rules: null };
    const typed = valueOf({ phone: "01001234567", email: "hello@test-shop-1.example", address: ADDRESS, hours: WEEK });
    const kept = compileBrief(sections, [], undefined, "Test shop", publicContact(typed));
    expect(kept).toContain("Contact (public; the only contact details to state):\n- Phone: +201001234567\n- Email: hello@test-shop-1.example\n- Hours: Saturday closed; Sunday – Monday 10:00-18:00; Tuesday – Friday closed");
    expect(kept).not.toMatch(/Test Street|Maadi|maps\.app/);
    const shown = compileBrief(sections, [], undefined, "Test shop", publicContact({ ...typed, showAddress: true }));
    expect(shown).toContain("- Address: 12 Test Street, Beside the test pharmacy, Maadi, Cairo\n- Map: https://maps.app.goo.gl/test1");
    // Nothing typed: no block, and the brief is what it was.
    expect(compileBrief(sections, [], undefined, "Test shop", publicContact(null))).toBe(compileBrief(sections, [], undefined, "Test shop"));
    expect(contactLines(publicContact({ ...typed, showAddress: true }), "ar")).toEqual(expect.arrayContaining(["تليفون: +201001234567", "العنوان: 12 Test Street، Beside the test pharmacy، المعادي، القاهرة"]));
    // Every field at its cap: the block stays small, since it is said with every call.
    const full = publicContact(valueOf({ phone: "01001234567", whatsapp: "01112223334", email: `${"a".repeat(240)}@test.example`, address: { governorate: "CAI", area: "other", areaText: "x".repeat(80), street: "x".repeat(200), landmark: "x".repeat(120), mapsLink: `https://maps.app.goo.gl/${"x".repeat(470)}` }, hours: WEEK, showAddress: true }));
    expect(contactLines(full, "en").join("\n").length).toBeLessThan(1_400);
  });
});
