import { describe, expect, it } from "vitest";
import { UnknownHosts } from "./unknown-hosts";

describe("UnknownHosts", () => {
  it("remembers a slug until its time is up", () => {
    let now = 1000;
    const hosts = new UnknownHosts(10, 60, () => now);
    expect(hosts.has("test-store-9")).toBe(false);
    hosts.add("test-store-9");
    expect(hosts.has("test-store-9")).toBe(true);
    now += 59_999;
    expect(hosts.has("test-store-9")).toBe(true);
    now += 1;
    expect(hosts.has("test-store-9")).toBe(false);
    expect(hosts.size).toBe(0);
  });

  it("never grows past its bound: the oldest goes first", () => {
    const hosts = new UnknownHosts(3, 60, () => 0);
    for (const slug of ["a", "b", "c", "d"]) hosts.add(slug);
    expect(hosts.size).toBe(3);
    expect(hosts.has("a")).toBe(false);
    expect(hosts.has("d")).toBe(true);
    // Asked for again, "b" becomes the newest.
    hosts.add("b");
    hosts.add("e");
    expect(hosts.has("b")).toBe(true);
    expect(hosts.has("c")).toBe(false);
  });
});
