import { contactOf } from "./message-rules";

describe("contactOf", () => {
  it("needs an email or a phone", () => {
    expect(contactOf({})).toEqual({ ok: false, field: "email", rule: "required" });
    expect(contactOf({ name: "Test Shopper", email: "  ", phone: "" })).toEqual({ ok: false, field: "email", rule: "required" });
  });

  it("keeps an email lowercased and a phone as the store's country keeps it", () => {
    expect(contactOf({ email: " Shopper-1@Example.TEST " })).toEqual({ ok: true, name: null, email: "shopper-1@example.test", phone: null });
    expect(contactOf({ name: " Test Shopper ", phone: "0100 000 0001" })).toEqual({ ok: true, name: "Test Shopper", email: null, phone: "+201000000001" });
    expect(contactOf({ phone: "٠١٠٠٠٠٠٠٠٠١" })).toMatchObject({ ok: true, phone: "+201000000001" });
  });

  it("refuses a phone the store does not take", () => {
    expect(contactOf({ email: "shopper-1@example.test", phone: "12345" })).toEqual({ ok: false, field: "phone", rule: "invalid" });
  });
});
