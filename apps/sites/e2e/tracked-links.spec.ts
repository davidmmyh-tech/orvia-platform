import { runSql } from "@orvistra/testing/e2e";
import { expect, test } from "@playwright/test";
import { API_DIR, CATALOG, E2E_DATABASE_URL, E2E_REDIS_URL, STORE_1, storeUrl } from "./env";

const CODE = "e2etestabc";
const LINK_ID = "00000000-0000-4000-8000-0000000000d1";
const sql = (statement: string) => runSql({ apiDir: API_DIR, databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL }, statement);

/** A store's tracked link, from the visit to the order (docs/features/commerce/tracked-links.md). */
test("an order is credited to the link its shopper came by, also after coming back directly", async ({ page, context }) => {
  sql(`INSERT INTO tracked_links (id, store_id, code, key, channel, campaign_title, created_at) VALUES ('${LINK_ID}', '${STORE_1.id}', '${CODE}', 'instagram:-:-', 'instagram', 'E2E campaign', now()) ON CONFLICT DO NOTHING`);
  const response = await page.goto(storeUrl(STORE_1.slug, `${CATALOG.tote.path}?via=${CODE}`));
  expect(response!.status()).toBe(200);
  const touch = (await context.cookies()).find((cookie) => cookie.name === "orvistra_touch")!;
  expect(touch).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/", value: expect.stringMatching(new RegExp(`^link\\.${CODE}\\.\\d+$`)) });

  // The address typed again: the last source known stays.
  await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
  expect((await context.cookies()).find((cookie) => cookie.name === "orvistra_touch")!.value).toBe(touch.value);

  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("link", { name: "Go to checkout" }).click();
  await page.getByLabel("Full name").fill("Test Shopper Link");
  await page.getByLabel("Mobile number").fill("01112345670");
  await page.getByLabel("Email").fill("shopper-e2e-link@example.test");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("heading", { name: "Thank you. Your order is placed." })).toBeVisible();
  const reference = new URL(page.url()).searchParams.get("ref")!;
  // Fails the run when the order is not the link's.
  sql(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM orders WHERE reference = '${reference}' AND source_kind = 'link' AND link_id = '${LINK_ID}') THEN RAISE EXCEPTION 'the order is not credited to the link'; END IF; END $$`);
});

test("a visit with no source leaves no cookie", async ({ page, context }) => {
  await page.goto(storeUrl(STORE_1.slug));
  expect((await context.cookies()).map((cookie) => cookie.name)).not.toContain("orvistra_touch");
});
