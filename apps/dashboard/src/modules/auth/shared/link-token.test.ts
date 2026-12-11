import { afterEach, describe, expect, it } from "vitest";
import { takeLinkToken } from "./link-token";

describe("takeLinkToken", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("reads the token from the fragment and removes it from the address bar", () => {
    window.history.replaceState(null, "", "/verify-email#token=abc_DEF-123");
    expect(takeLinkToken()).toBe("abc_DEF-123");
    expect(window.location.href).not.toContain("abc_DEF-123");
    expect(window.location.pathname).toBe("/verify-email");
  });

  it("gives the same token when asked again on that page", () => {
    window.history.replaceState(null, "", "/reset-password#token=tok-1");
    expect(takeLinkToken()).toBe("tok-1");
    expect(takeLinkToken()).toBe("tok-1");
  });

  it("ignores a token in the query string", () => {
    window.history.replaceState(null, "", "/confirm-email?token=abc");
    expect(takeLinkToken()).toBeNull();
  });
});
