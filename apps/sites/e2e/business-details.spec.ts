import { expect, test } from "@playwright/test";
import { STORE_1, STORE_2, storeUrl } from "./env";

const SHOTS = process.env.SITES_SHOTS_DIR;
const shot = async (page: import("@playwright/test").Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};

/**
 * How a business is reached, on its store's pages (docs/features/business-details.md): what it
 * lets the public know, drawn by its template with the platform's words. Store 1's business shows
 * its address; store 2's keeps it private, so nothing of where it is reaches a page.
 */
test.describe("a business's contact on its store", () => {
  test("the contact page has the phone, WhatsApp, email, address with its map and the hours, each a real link", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, "/contact"));
    const details = page.locator('[data-contact="details"]');
    await expect(details.getByRole("link", { name: "+20 100 123 4567" })).toHaveAttribute("href", "tel:+201001234567");
    await expect(details.getByRole("link", { name: "+20 111 222 3334" })).toHaveAttribute("href", "https://wa.me/201112223334");
    await expect(details.getByRole("link", { name: "hello@test-brand-1.example" })).toHaveAttribute("href", "mailto:hello@test-brand-1.example");
    await expect(details.getByText("12 Test Street, Beside the test pharmacy, Maadi, Cairo")).toBeVisible();
    await expect(details.getByRole("link", { name: "Open the map" })).toHaveAttribute("href", "https://maps.app.goo.gl/test1");
    await expect(details.getByText("Opening hours")).toBeVisible();
    await expect(details.getByText("Sunday – Thursday")).toBeVisible();
    await expect(details.getByText("10:00 – 18:00")).toBeVisible();
    await expect(details.getByText("Closed").first()).toBeVisible();
    // The brief's own channels stay beside it.
    await expect(page.getByRole("link", { name: "instagram.com/test-brand-1" })).toBeVisible();
    // Its WhatsApp channel is not: the business has one WhatsApp here, the number in its details.
    await expect(page.locator("main")).not.toContainText("+20 100 000 0000");
    await shot(page, "business-contact-en-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(details.getByRole("link", { name: "Open the map" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, "business-contact-en-390");
  });

  test("in Arabic the page reads right to left, with the places' Arabic names and the platform's Egyptian words", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, "/ar/contact"));
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const details = page.locator('[data-contact="details"]');
    await expect(details.getByText("12 Test Street، Beside the test pharmacy، المعادي، القاهرة")).toBeVisible();
    await expect(details.getByText("التليفون")).toBeVisible();
    await expect(details.getByText("مواعيد الشغل")).toBeVisible();
    await expect(details.getByRole("link", { name: "افتح الخريطة" })).toHaveAttribute("href", "https://maps.app.goo.gl/test1");
    await expect(details.getByRole("link", { name: "+20 100 123 4567" })).toHaveAttribute("href", "tel:+201001234567");
    await shot(page, "business-contact-ar-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, "business-contact-ar-390");
  });

  test("every page's footer carries the phone, the email and the area, and the home page tells a search engine", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug));
    const line = page.locator('[data-contact="line"]');
    await expect(line.getByRole("link", { name: "+20 100 123 4567" })).toHaveAttribute("href", "tel:+201001234567");
    await expect(line.getByText("Maadi, Cairo")).toBeVisible();
    await expect(line).not.toContainText("12 Test Street");
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const organization = blocks.map((block) => JSON.parse(block) as Record<string, unknown>).find((item) => item["@type"] === "Organization");
    expect(organization).toMatchObject({ telephone: "+201001234567", email: "hello@test-brand-1.example", address: { "@type": "PostalAddress", streetAddress: "12 Test Street", addressLocality: "Maadi", addressRegion: "Cairo", addressCountry: "EG" } });
  });

  test("a private address is on no page: the phone is shown, and nothing of where the business is", async ({ page }) => {
    for (const path of ["/contact", "/"]) {
      await page.goto(storeUrl(STORE_2.slug, path));
      await expect(page.getByRole("link", { name: "+20 100 123 4568" }).first()).toHaveAttribute("href", "tel:+201001234568");
      const html = await page.content();
      for (const secret of ["Private Test Street", "maps.app.goo.gl/test2", "الدقي", "Dokki", "PostalAddress"]) expect(html, `${path}: ${secret}`).not.toContain(secret);
    }
    await page.goto(storeUrl(STORE_2.slug, "/contact"));
    await expect(page.locator('[data-contact="details"]').getByText("العنوان")).toHaveCount(0);
  });
});
