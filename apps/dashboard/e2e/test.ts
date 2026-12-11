import { createHash } from "node:crypto";
import { test as base } from "@playwright/test";
import { API_PORT } from "./env";

export { expect } from "@playwright/test";

/** A stable address per test in 10.0.0.0/8, so per-IP limits (5 sign-ups an hour) apply per test. */
function visitorIp(testId: string): string {
  const [a, b, c] = createHash("sha256").update(testId).digest();
  return `10.${a}.${b}.${c! || 1}`;
}

/**
 * Each test is its own visitor. The e2e API trusts one proxy hop (TRUST_PROXY=1), as it does
 * behind the production proxy, and every API call from the page carries the test's own
 * X-Forwarded-For. Added at the network layer, so CORS never sees the header.
 */
export const test = base.extend({
  page: async ({ page }, provide, testInfo) => {
    const ip = visitorIp(`${testInfo.testId}-${testInfo.retry}`);
    await page.route(`http://localhost:${API_PORT}/**`, (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }));
    await provide(page);
  },
});
