import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/lib/api";
import { mockApi, ok } from "@/test/render";
import {
  fetchSetupStatus,
  isSetupKnownDone,
  SETUP_DONE_STORAGE_KEY,
  setupPending,
} from "./setup-query";

const status = (value: "open" | "closed" | "done") => () =>
  ok({ status: value, tokenRequired: false });

describe("setup status in the browser", () => {
  beforeEach(() => queryClient.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("asks the API once, remembers done, then never asks again", async () => {
    const requests = mockApi({ "GET /v1/admin/auth/setup": status("done") });

    expect(await setupPending()).toBe(false);
    expect(isSetupKnownDone()).toBe(true);

    queryClient.clear();
    expect(await setupPending()).toBe(false);
    expect(requests.filter((r) => r.url.endsWith("/v1/admin/auth/setup"))).toHaveLength(1);
  });

  it.each(["open", "closed"] as const)(
    "sends sign-in to setup while %s, and stores nothing",
    async (value) => {
      mockApi({ "GET /v1/admin/auth/setup": status(value) });
      expect(await setupPending()).toBe(true);
      expect(window.localStorage.getItem(SETUP_DONE_STORAGE_KEY)).toBeNull();
    },
  );

  it("forgets done when the API says setup is open again (a reset database)", async () => {
    window.localStorage.setItem(SETUP_DONE_STORAGE_KEY, "1");
    mockApi({ "GET /v1/admin/auth/setup": status("open") });

    expect(await fetchSetupStatus()).toMatchObject({ status: "open" });
    expect(isSetupKnownDone()).toBe(false);
  });

  it("shows sign-in when the API cannot answer, and stores nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    expect(await setupPending()).toBe(false);
    expect(isSetupKnownDone()).toBe(false);
  });
});
