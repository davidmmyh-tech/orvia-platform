import { expect, test } from "@playwright/test";
import { runSql } from "@orvistra/testing/e2e";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL, previewUrl, STORE_1, STORE_2, storeUrl, SUSPENDED_STORE } from "./env";

const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
/** Fails unless exactly one report matches: the database is the only place a report can be seen from here. */
const expectOneReport = (where: string) => runSql(stores, `DO $$ BEGIN IF (SELECT count(*) FROM store_reports WHERE ${where}) <> 1 THEN RAISE EXCEPTION 'no such report, or more than one'; END IF; END $$;`);

/** What every store carries whatever its template, and what staff's suspension does (docs/features/sites/abuse-controls.md). */
test.describe("a store's footer", () => {
  test("has the way to report the store and whose platform it is, in the store's language", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug));
    const footer = page.getByRole("contentinfo", { name: "About this store" });
    await expect(footer.getByRole("link", { name: "Report this store" })).toHaveAttribute("href", "/report");
    await expect(footer.getByText("Powered by Orvistra")).toBeVisible();

    await page.goto(storeUrl(STORE_2.slug));
    const arabic = page.getByRole("contentinfo", { name: "عن هذا المتجر" });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(arabic.getByRole("link", { name: "الإبلاغ عن هذا المتجر" })).toBeVisible();
    await expect(arabic.getByText("يعمل بواسطة أورفيسترا")).toBeVisible();
  });
});

test.describe("reporting a store", () => {
  test("a visitor says what is wrong and it reaches staff, for that store and no other", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug));
    await page.getByRole("link", { name: "Report this store" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Report this store" })).toBeVisible();
    expect(page.url()).toBe(storeUrl(STORE_1.slug, "/report"));
    await expect(page.getByText("Your report goes to the Orvistra team, not to the store.")).toBeVisible();

    // Nothing is sent without a reason, or with an address that is none.
    await page.getByLabel("Your email (optional)").fill("not an address");
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Choose what the problem is.")).toBeVisible();
    await expect(page.getByText("Enter a valid email address, or leave it empty.")).toBeVisible();

    await page.getByRole("radio", { name: "Counterfeits, or it copies a brand" }).check();
    await page.getByLabel("Details (optional)").fill("e2e report one: copies a known name");
    await page.getByLabel("Your email (optional)").fill("visitor-1@example.test");
    const sent = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/api/reports"));
    await page.getByRole("button", { name: "Send report" }).click();
    expect((await sent).status()).toBe(204);
    await expect(page.getByRole("status")).toContainText("Thank you. We have your report.");
    expectOneReport(`store_id = '${STORE_1.id}' AND reason = 'counterfeit' AND note = 'e2e report one: copies a known name' AND contact_email = 'visitor-1@example.test' AND closed_at IS NULL`);

    await page.getByRole("link", { name: "Back to the store" }).click();
    await expect(page.getByTestId("store-root")).toHaveAttribute("data-store", STORE_1.slug);
  });

  test("in Arabic on a store whose language is Arabic", async ({ page }) => {
    await page.goto(storeUrl(STORE_2.slug, "/report"));
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "الإبلاغ عن هذا المتجر" })).toBeVisible();
    await page.getByRole("button", { name: "إرسال البلاغ" }).click();
    await expect(page.getByText("اختر نوع المشكلة.")).toBeVisible();
    await page.getByRole("radio", { name: "شيء آخر" }).check();
    await page.getByRole("button", { name: "إرسال البلاغ" }).click();
    await expect(page.getByRole("status")).toContainText("شكرًا لك. وصلنا بلاغك.");
    expectOneReport(`store_id = '${STORE_2.id}' AND reason = 'other' AND note = '' AND contact_email IS NULL`);
  });
});

test.describe("a store staff suspended", () => {
  test("is gone for visitors: its address says there is no store, and its preview link does not work", async ({ page }) => {
    const response = await page.goto(storeUrl(SUSPENDED_STORE.slug));
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("There's no store at this address");
    await expect(page.getByText(SUSPENDED_STORE.id)).toHaveCount(0);

    const preview = await page.goto(previewUrl(SUSPENDED_STORE.previewToken));
    expect(preview?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This preview link doesn't work");
  });
});
