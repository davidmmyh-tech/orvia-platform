import { expect, test } from "./test";
import { openUserMenu, signUpAndVerify } from "./journeys";
import { uniqueEmail } from "./outbox";

test.describe("a store's discounts (docs/features/commerce/discounts.md)", () => {
  test("an owner adds a code, sees it running, ends it, and reads the list in Arabic", async ({ page }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 83");

    // A store with an address and a currency.
    await page.getByRole("link", { name: "Products", exact: true }).click();
    await page.getByRole("link", { name: "Set up your website" }).click();
    await page.getByLabel("Address", { exact: true }).fill("test-store-83");
    await expect(page.getByText("This address is free.")).toBeVisible();
    const storeSaved = page.waitForResponse((response) => response.request().method() === "PUT" && response.url().endsWith("/store"));
    await page.getByRole("button", { name: "Save" }).click();
    expect((await storeSaved).status()).toBe(200);
    await page.getByRole("link", { name: "Products", exact: true }).click();
    await page.getByRole("link", { name: "Choose the currency" }).click();
    const store = page.getByRole("region", { name: "Currency and stock" });
    await store.getByRole("button", { name: "Done" }).click();
    await expect(store.getByRole("button", { name: "Edit" })).toBeVisible();

    await page.getByRole("link", { name: "Discounts", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Discounts" })).toBeVisible();
    await expect(page.getByText(/No discounts yet\./)).toBeVisible();

    // A code: refused while it is too short, then saved upper case.
    await page.getByRole("button", { name: "Add a discount" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add a discount" });
    await dialog.getByLabel("Code").fill("w1");
    await dialog.getByLabel("How much").fill("10");
    await dialog.getByRole("button", { name: "Save discount" }).click();
    await expect(dialog.getByText("Use 3 to 32 letters, digits, - or _.")).toBeVisible();
    await dialog.getByLabel("Code").fill("welcome10");
    await dialog.getByLabel("Runs for (days)").fill("7");
    const saved = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/discounts"));
    await dialog.getByRole("button", { name: "Save discount" }).click();
    expect((await saved).status()).toBe(201);
    await expect(dialog).toBeHidden();
    const row = page.getByRole("row", { name: /WELCOME10/ });
    await expect(row).toContainText("10%");
    await expect(row).toContainText("Running");

    const ended = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/end"));
    await row.getByRole("button", { name: "End WELCOME10 now" }).click();
    expect((await ended).status()).toBe(201);
    await expect(row).toContainText("Ended");

    // In Arabic, right to left.
    await openUserMenu(page);
    await page.getByRole("menuitem", { name: "Language" }).click();
    await page.getByRole("menuitemradio", { name: "العربية" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1, name: "الخصومات" })).toBeVisible();
    await expect(page.getByRole("row", { name: /WELCOME10/ })).toContainText("انتهى");
  });
});
