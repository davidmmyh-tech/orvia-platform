import { describe, expect, it } from "vitest";
import { accountPageOf, accountProblemOf, accountStepAddress, addressText, readAccountForm, readAccountStep, shopperCookie, shopperToken } from "./account-rules";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

describe("account rules", () => {
  it("keeps or forgets the session's cookie, and sends on only a token", () => {
    const token = "a".repeat(43);
    expect(shopperCookie(token, true)).toBe(`orvistra_shopper=${token}; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax; Secure`);
    expect(shopperCookie(null, false)).toBe("orvistra_shopper=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
    expect(shopperToken(token)).toBe(token);
    expect(shopperToken("not a token")).toBeNull();
  });

  it("reads the forms the account pages post", () => {
    expect(readAccountForm(form({ kind: "ask", email: " shopper@example.test " }))).toEqual({ kind: "ask", email: "shopper@example.test" });
    expect(readAccountForm(form({ kind: "ask", email: "" }))).toBeNull();
    expect(readAccountForm(form({ kind: "signIn", email: "shopper@example.test", code: "123 456" }))).toEqual({ kind: "signIn", email: "shopper@example.test", code: "123 456" });
    expect(readAccountForm(form({ kind: "removeAddress", addressId: "nope" }))).toBeNull();
    expect(readAccountForm(form({ kind: "delete" }))).toBeNull();
    expect(readAccountForm(form({ kind: "delete", confirm: "yes" }))).toEqual({ kind: "delete" });
    expect(readAccountForm(form({ kind: "other" }))).toBeNull();
  });

  it("says the API's answer as the page does", () => {
    expect(accountProblemOf(400, "shopper_code_invalid")).toBe("code");
    expect(accountProblemOf(429, undefined)).toBe("tooMany");
    expect(accountProblemOf(400, "validation_failed")).toBe("email");
    expect(accountProblemOf(500, "anything")).toBe("failed");
  });

  it("writes and reads the page's steps", () => {
    expect(accountStepAddress("/ar/account", { step: "code", email: "a+b@example.test" }, "code")).toBe("/ar/account?step=code&email=a%2Bb%40example.test&problem=code");
    expect(accountStepAddress("/account", { step: "email" })).toBe("/account");
    expect(readAccountStep({ step: "code", email: "a@example.test" })).toEqual({ step: "code", email: "a@example.test" });
    expect(readAccountStep({ step: "code" })).toEqual({ step: "email" });
    expect(readAccountStep({ step: "delete" })).toEqual({ step: "delete" });
  });

  it("reads a saved address in the page's language", () => {
    const say = (text: { en: string; ar: string }) => text.ar;
    expect(addressText({ governorate: { key: "CAI", name: { en: "Cairo", ar: "القاهرة" } }, area: { key: "1", name: { en: "Nasr City", ar: "مدينة نصر" } }, city: null, line: "5 Test Street" }, say)).toBe("5 Test Street, مدينة نصر, القاهرة");
    expect(addressText({ governorate: null, area: null, city: "Dubai", line: "Street 3" }, say)).toBe("Street 3, Dubai");
  });
});

describe("the account page a form came from", () => {
  it("is the page in the shopper's language, or the default one's", () => {
    expect(accountPageOf("/ar/account")).toEqual({ page: "/ar/account", language: "ar" });
    expect(accountPageOf("/account")).toEqual({ page: "/account", language: null });
    expect(accountPageOf("https://elsewhere.test/account")).toEqual({ page: "/account", language: null });
    expect(accountPageOf("//elsewhere.test/account")).toEqual({ page: "/account", language: null });
  });
});
