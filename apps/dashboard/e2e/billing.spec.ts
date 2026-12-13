import { expect, test } from "./test";
import { goFromMenu, signUpAndVerify, useArabic } from "./journeys";
import { emailTo, uniqueEmail } from "./outbox";

test.describe("subscriptions and payments (docs/features/billing/subscriptions-and-payments.md)", () => {
  test("an owner subscribes with a test payment, reads the receipt and asks for a refund", async ({
    page,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 30");
    await goFromMenu(page, "Billing");
    // A new account works on its trial until it subscribes.
    await expect(page.getByRole("heading", { level: 2, name: "Free trial" })).toBeVisible();
    await page.getByRole("link", { name: "Choose a plan" }).click();

    await page.getByRole("button", { name: "Subscribe" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("This is a test payment: no money is taken.")).toBeVisible();
    await dialog.getByRole("button", { name: /^Pay/ }).click();

    await expect(page.getByRole("heading", { level: 2, name: "Test Starter" })).toBeVisible();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    await expect(page.getByText(/^Renews on /)).toBeVisible();
    expect((await emailTo(owner, "subscription_started")).subject).toContain("Test Starter");

    await page.getByRole("link", { name: "Payments and receipts" }).click();
    await page
      .getByRole("link", { name: /2026-|20\d\d-/ })
      .first()
      .click();
    await expect(page.getByRole("heading", { level: 1, name: /^Receipt / })).toBeVisible();
    await page.getByRole("button", { name: "Request a refund" }).click();
    await page.getByRole("dialog").getByLabel("Why you're asking").fill("We are testing refunds.");
    await page.getByRole("dialog").getByRole("button", { name: "Send request" }).click();
    await expect(
      page.getByText("We received your request. We'll email you when it's decided."),
    ).toBeVisible();
  });

  test("the plan's limits apply: Test Starter allows one workspace, so Buy more replaces adding one (trial-and-limits.md)", async ({
    page,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 32");
    await goFromMenu(page, "Billing");
    await page.getByRole("link", { name: "Choose a plan" }).click();
    await page.getByRole("button", { name: "Subscribe" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^Pay/ }).click();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    await expect(page.getByText("1 of 1", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("banner").getByRole("link", { name: /^AI credits: / }),
    ).toBeVisible();

    await goFromMenu(page, "Workspaces");
    await expect(page.getByRole("link", { name: "Buy more" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add workspace" })).toBeHidden();
  });

  test("at the limit the owner buys a workspace from Buy more, then can add a second (add-ons-and-credits.md)", async ({
    page,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 34");
    await goFromMenu(page, "Billing");
    await page.getByRole("link", { name: "Choose a plan" }).click();
    await page.getByRole("button", { name: "Subscribe" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^Pay/ }).click();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();

    await goFromMenu(page, "Workspaces");
    await page.getByRole("link", { name: "Buy more" }).click();
    const dialog = page.getByRole("dialog", { name: "Add workspaces to your plan" });
    await expect(dialog.getByText("This is a test payment: no money is taken.")).toBeVisible();
    await dialog.getByRole("button", { name: /^Pay/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Workspaces added: 1")).toBeVisible();
    await expect(page.getByText("1 of 2", { exact: true })).toBeVisible();
    expect((await emailTo(owner, "add_on_bought")).to).toBe(owner);
    await expect(page).toHaveURL(/\/billing$/);

    await goFromMenu(page, "Workspaces");
    await page.getByRole("button", { name: "Add workspace" }).click();
    await page.getByRole("dialog").getByRole("textbox", { name: "Name" }).fill("Test Business 35");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByText("Test Business 35").first()).toBeVisible();
  });

  test("in Arabic: subscribing and seeing the plan", async ({ page }, testInfo) => {
    await useArabic(page);
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 31", "ar");
    await goFromMenu(page, "الفوترة", "ar");
    await page.getByRole("link", { name: "اختيار خطة" }).click();
    await page.getByRole("button", { name: "اشترك" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^ادفع/ }).click();
    await expect(page.getByRole("heading", { level: 2, name: "باقة الاختبار" })).toBeVisible();
    await expect(page.getByText("نشطة", { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });
});
