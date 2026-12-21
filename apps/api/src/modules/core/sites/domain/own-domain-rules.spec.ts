import { confirmLook, DOMAIN_WAIT_DAYS, forwardFrom, liveVerdict, nextLook, ownUrl, platformDomains, readOwnHostname, recordsOf, waitEnds } from "./own-domain-rules";

const PLATFORM = platformDomains(["stores.example.net", "https://app.example.org", "http://localhost:4000", undefined]);

describe("readOwnHostname", () => {
  it.each([
    ["www.example.com", "www.example.com", "example.com"],
    ["  Shop.Example.COM. ", "shop.example.com", "example.com"],
    ["https://shop.example.com/products?x=1", "shop.example.com", "example.com"],
    ["shop.example.com.eg", "shop.example.com.eg", "example.com.eg"],
    ["متجر.example.com", "xn--pgbep1f.example.com", "example.com"],
  ])("reads %s", (typed, hostname, domain) => {
    expect(readOwnHostname(typed, PLATFORM)).toEqual({ hostname, domain });
  });

  it("takes a bare domain for its www", () => {
    expect(readOwnHostname("example.com", PLATFORM)).toEqual({ hostname: "www.example.com", domain: "example.com" });
    expect(readOwnHostname("example.com.eg", PLATFORM)).toEqual({ hostname: "www.example.com.eg", domain: "example.com.eg" });
  });

  it.each(["", "shop", "com", "com.eg", "10.0.0.1", "shop.example.com:8080", "a..example.com", "-a.example.com", "shop.test", "sh_op.example.com", "user@example.com", `${"a".repeat(64)}.example.com`])("refuses %s", (typed) => {
    expect(readOwnHostname(typed, PLATFORM)).toBe("invalid");
  });

  it("refuses the platform's own domains, and what is under them", () => {
    expect(readOwnHostname("test-store-1.stores.example.net", PLATFORM)).toBe("reserved");
    expect(readOwnHostname("example.org", PLATFORM)).toBe("reserved");
    expect(readOwnHostname("my.example.org", PLATFORM)).toBe("reserved");
    // A name that only ends in the same letters is someone else's.
    expect(readOwnHostname("shop.notexample.org", PLATFORM)).toMatchObject({ domain: "notexample.org" });
  });
});

describe("recordsOf", () => {
  const row = { hostname: "shop.example.com", proofToken: "test-token", status: "unproved" as const, problem: "proof_missing", provedAt: null };

  it("names both records whole and as a domain company asks for them", () => {
    expect(recordsOf(row, "domains.stores.example.net")).toEqual([
      { purpose: "proof", type: "TXT", name: "_orvistra.example.com", host: "_orvistra", value: "orvistra-verify=test-token", found: false },
      { purpose: "route", type: "CNAME", name: "shop.example.com", host: "shop", value: "domains.stores.example.net", found: false },
    ]);
  });

  it("says what was found", () => {
    const found = (status: "connecting" | "live", problem: string | null) => recordsOf({ ...row, status, problem, provedAt: new Date() }, "t.example.net").map((record) => record.found);
    expect(found("connecting", "not_pointing")).toEqual([true, false]);
    expect(found("connecting", "securing")).toEqual([true, true]);
    expect(found("live", null)).toEqual([true, true]);
  });
});

describe("the rest", () => {
  it("offers a forward only for a www", () => {
    expect(forwardFrom("www.example.com")).toBe("example.com");
    expect(forwardFrom("shop.example.com")).toBeNull();
  });

  it("looks often in the first hour, then now and then", () => {
    const since = new Date("2027-01-01T00:00:00Z");
    const at = (minutes: number) => new Date(since.getTime() + minutes * 60_000);
    expect(nextLook(since, at(5))).toEqual(at(7));
    expect(nextLook(since, at(90))).toEqual(at(105));
    expect(waitEnds(since)).toEqual(at(DOMAIN_WAIT_DAYS * 24 * 60));
    expect(confirmLook(at(0))).toEqual(at(2));
  });

  it("gives up a live domain only after a second failed look", () => {
    expect(liveVerdict("live", true)).toBe("fine");
    expect(liveVerdict("waiting", false)).toBe("suspect");
    expect(liveVerdict(null, true)).toBe("lost");
  });

  it("writes the address with the scheme and port stores are served on", () => {
    expect(ownUrl("www.example.com", "http://preview.localhost:3001")).toBe("http://www.example.com:3001");
    expect(ownUrl("www.example.com", "https://preview.stores.example.net")).toBe("https://www.example.com");
    expect(ownUrl("www.example.com", undefined)).toBeNull();
  });
});
