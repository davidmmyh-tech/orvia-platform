import { signupCountryAllowed } from "./signup-country";

describe("signupCountryAllowed", () => {
  it("allows Egypt, in any case", () => {
    expect(signupCountryAllowed("EG", undefined)).toBe(true);
    expect(signupCountryAllowed(" eg ", undefined)).toBe(true);
  });

  it("refuses any other country, and Cloudflare's unknown and Tor codes", () => {
    for (const header of ["US", "SA", "XX", "T1"]) expect(signupCountryAllowed(header, undefined)).toBe(false);
  });

  it("refuses a request with no country", () => {
    expect(signupCountryAllowed(undefined, undefined)).toBe(false);
    expect(signupCountryAllowed("", undefined)).toBe(false);
  });

  it("takes the stand-in only when there is no header", () => {
    expect(signupCountryAllowed(undefined, "EG")).toBe(true);
    expect(signupCountryAllowed("US", "EG")).toBe(false);
  });
});
