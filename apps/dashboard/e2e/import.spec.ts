import { expect, test } from "./test";
import { signUpAndVerify } from "./journeys";
import { uniqueEmail } from "./outbox";

const file = (rows: string[]) => ({ name: "products.csv", mimeType: "text/csv", buffer: Buffer.from(["\uFEFFالاسم,Selling price,المقاس,كود", ...rows].join("\r\n")) });

test("a merchant's own file becomes products, with a default for what it lacks (docs/features/commerce/catalog.md, Importing products)", async ({ page }, testInfo) => {
  await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 81");
  await page.getByRole("link", { name: "Products" }).click();
  await page.getByRole("link", { name: "Set up your website" }).click();
  await page.getByLabel("Address", { exact: true }).fill("test-store-81");
  await expect(page.getByText("This address is free.")).toBeVisible();
  const saved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/store"));
  await page.getByRole("button", { name: "Save" }).click();
  expect((await saved).status()).toBe(200);

  await page.getByRole("link", { name: "Products" }).click();
  await page.getByRole("link", { name: "Import products" }).click();
  const many = Array.from({ length: 58 }, (_, at) => `منتج تجريبي ${String(at + 1)},"1,250.50",,T-${String(at + 1)}`);
  const rows = ["قميص تجريبي,300,S,TEE-S", ",300,M,TEE-M", "كوب تجريبي,اسأل,,MUG", ...many];
  await page.locator('input[type="file"]').setInputFiles(file(rows));

  // The names it knows are matched, in Arabic or English; a stock number for all is typed once.
  await expect(page.getByRole("combobox", { name: "Column for Name in English" })).toContainText("الاسم");
  await expect(page.getByRole("combobox", { name: "Column for Price", exact: true })).toContainText("Selling price");
  await expect(page.getByRole("combobox", { name: "Column for Option 1: value" })).toContainText("المقاس");
  await page.getByRole("textbox", { name: "Default for In stock" }).fill("5");
  await page.screenshot({ path: testInfo.outputPath("import-match.png"), fullPage: true });
  await page.getByRole("button", { name: "Check my file" }).click();

  await expect(page.getByRole("group", { name: "Products to add" })).toContainText("59");
  await expect(page.getByRole("group", { name: "Left out" })).toContainText("1");
  await expect(page.getByRole("row", { name: /اسأل/ })).toContainText("We can't read it as one number.");
  await page.getByRole("checkbox", { name: "Also put the ready ones on my store" }).click();
  await page.screenshot({ path: testInfo.outputPath("import-check.png"), fullPage: true });

  // Each batch is held back a moment, to see it said while it runs.
  await page.route("**/catalog/import", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.getByRole("button", { name: "Add 59 products" }).click();
  await expect(page.getByText("0 of 59 products")).toBeVisible();
  await expect(page.getByText(/Adding “قميص تجريبي” and 24 more/)).toBeVisible();
  await expect(page.getByText("25 of 59 products")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("import-run.png"), fullPage: true });
  await expect(page.getByText("Your products are in")).toBeVisible();
  await expect(page.getByRole("group", { name: "Products added" })).toContainText("59");

  await page.getByRole("link", { name: "See my products" }).click();
  await page.getByRole("textbox", { name: "Search" }).fill("TEE-M");
  const shirt = page.getByRole("row", { name: /قميص تجريبي/ });
  await expect(shirt).toContainText("On your store");
  await expect(shirt).toContainText("10");

  // The file corrected and brought again adds only what was missing.
  await page.getByRole("link", { name: "Import products" }).click();
  await page.locator('input[type="file"]').setInputFiles(file(rows.map((row) => row.replace("اسأل", "٩٠"))));
  await page.getByRole("button", { name: "Check my file" }).click();
  await expect(page.getByRole("group", { name: "Products to add" })).toContainText("1");
  await expect(page.getByText("Already in your store from an earlier import: 59. They stay as they are.")).toBeVisible();
});
