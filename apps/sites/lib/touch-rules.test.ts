import { writeTouch } from "@orvistra/templates";
import { describe, expect, it } from "vitest";
import { fromSearch, touchCookie, touchNow, touchOf } from "./touch-rules";

const now = new Date("2027-02-10T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
const link = writeTouch({ kind: "link", code: "abcdefgh23", at: daysAgo(2) });
const came = (more: Partial<Parameters<typeof touchNow>[0]> = {}) => touchNow({ link: null, entry: true, referer: null, cookie: undefined, now, ...more });

describe("where a store's visitor came from", () => {
  it("is the tracked link they opened, over whatever was known", () => {
    expect(came({ link: "zzzzzzzz77", cookie: link })).toEqual({ touch: writeTouch({ kind: "link", code: "zzzzzzzz77", at: now }), changed: true });
    // Also from a page of the store itself.
    expect(came({ link: "zzzzzzzz77", entry: false }).changed).toBe(true);
  });

  it("is a search engine that sent them, over an older link", () => {
    expect(came({ referer: "https://www.google.com.eg/", cookie: link })).toEqual({ touch: writeTouch({ kind: "search", at: now }), changed: true });
  });

  it("stays the last one known when they come back directly, or from a site that says nothing", () => {
    expect(came({ cookie: link })).toEqual({ touch: link, changed: false });
    expect(came({ cookie: link, referer: "https://social.example/post" })).toEqual({ touch: link, changed: false });
  });

  it("is not known after 7 days, or with no source, or with a code or a cookie that is not one", () => {
    expect(came({ cookie: writeTouch({ kind: "search", at: daysAgo(8) }) }).touch).toBeNull();
    expect(came()).toEqual({ touch: null, changed: false });
    expect(came({ link: "<script>", cookie: "nonsense" })).toEqual({ touch: null, changed: false });
    expect(touchOf("link.abc.1", now)).toBeNull();
  });

  it("knows search engines by their results' host only", () => {
    for (const referer of ["https://www.google.com/", "https://google.com.eg/search", "https://www.google.co.uk/", "https://www.bing.com/search", "https://duckduckgo.com/", "https://search.yahoo.com/", "https://eg.search.yahoo.com/"]) expect(fromSearch(referer)).toBe(true);
    for (const referer of [null, "", "nonsense", "https://mail.google.com/", "https://google.com.evil.example/", "https://notgoogle.com/", "https://social.example/google.com"]) expect(fromSearch(referer)).toBe(false);
  });

  it("is kept on the store's own host, out of a script's reach", () => {
    expect(touchCookie(link, true)).toBe(`orvistra_touch=${link}; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax; Secure`);
    expect(touchCookie(link, false)).not.toContain("Secure");
  });
});
