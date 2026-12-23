import { runSql } from "@orvistra/testing/e2e";
import type { Page } from "@playwright/test";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { expect, test } from "./test";
import { goFromMenu, openWorkspaceMenu, signUpAndVerify, useArabic } from "./journeys";
import { emailTo, uniqueEmail } from "./outbox";

/**
 * Staff let the owner's account have a second workspace (an override), or take it back: the free
 * account has one (billing/free-account.md), and these journeys start with two.
 */
function allowTwoWorkspaces(ownerEmail: string, allow: boolean): void {
  const account = `SELECT m.account_id FROM account_members m JOIN users u ON u.id = m.user_id WHERE u.email = '${ownerEmail}' AND m.role = 'owner'`;
  runSql(
    { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR },
    allow
      ? `INSERT INTO account_limit_overrides (account_id, feature, "limit", reason, set_by_id, set_at) SELECT account_id, 'workspaces', '{"unlimited":false,"max":2}', 'e2e', gen_random_uuid(), now() FROM (${account}) a;`
      : `DELETE FROM account_limit_overrides WHERE feature = 'workspaces' AND account_id IN (${account});`,
  );
}

/** Subscribes to the test package from the billing page, the plan alone. */
async function subscribe(page: Page): Promise<void> {
  await goFromMenu(page, "Billing");
  await page.getByRole("link", { name: "Choose a plan" }).click();
  await page.getByRole("button", { name: "Subscribe" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Pay/ }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
}

test.describe("subscriptions and payments (docs/features/billing/subscriptions-and-payments.md)", () => {
  test("an owner subscribes with a test payment, reads the receipt and asks for a refund", async ({
    page,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 30");
    await goFromMenu(page, "Billing");
    // A new account is the free account until it subscribes.
    await expect(page.getByRole("heading", { level: 2, name: "Free" })).toBeVisible();
    await page.getByRole("link", { name: "Choose a plan" }).click();

    await page.getByRole("button", { name: "Subscribe" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("This is a test payment: no money is taken.")).toBeVisible();
    await dialog.getByRole("button", { name: /^Pay/ }).click();

    await expect(page.getByRole("heading", { level: 2, name: "Test Starter" })).toBeVisible();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    await expect(page.getByText(/^Paid until /)).toBeVisible();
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

  test("the plan's limits apply: Test Starter allows one workspace, so Buy more replaces adding one (free-account.md)", async ({
    page,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 32");
    await goFromMenu(page, "Billing");
    await page.getByRole("link", { name: "Choose a plan" }).click();
    await page.getByRole("button", { name: "Subscribe" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^Pay/ }).click();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    await expect(page.getByRole("group", { name: "Workspaces" }).getByText("1 of 1", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("banner").getByRole("button", { name: /^AI credits: / }),
    ).toBeVisible();

    await goFromMenu(page, "Workspaces");
    await expect(page.getByRole("link", { name: "Buy more" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add workspace" })).toBeHidden();
  });

  test("at the limit the owner buys a workspace slot from Buy more, adds a second workspace, and stops paying for it at renewal (renewing-lines.md)", async ({
    page,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 34");
    await subscribe(page);

    await goFromMenu(page, "Workspaces");
    await page.getByRole("link", { name: "Buy more" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a workspace to your plan" });
    await expect(dialog.getByText("This is a test payment: no money is taken.")).toBeVisible();
    await expect(dialog.getByText(/^Today you pay /)).toBeVisible();
    await dialog.getByRole("button", { name: /^Pay/ }).click();
    await expect(dialog).toBeHidden();
    // A paid place with no workspace in it yet.
    await expect(page.getByText("Not in use yet", { exact: true })).toBeVisible();
    await expect(page.getByText("1 of 2", { exact: true })).toBeVisible();
    expect((await emailTo(owner, "line_bought")).to).toBe(owner);
    await expect(page).toHaveURL(/\/billing$/);

    await goFromMenu(page, "Workspaces");
    await page.getByRole("button", { name: "Add workspace" }).click();
    await page.getByRole("dialog").getByRole("textbox", { name: "Name" }).fill("Test Business 35");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByText("Test Business 35").first()).toBeVisible();

    // The bill names the workspace; the owner stops paying for it, and it is told when it locks.
    await goFromMenu(page, "Billing");
    await expect(page.getByRole("heading", { name: /^Renewing on / })).toBeVisible();
    const keep = page.getByRole("switch", { name: "Test Business 35" });
    await expect(keep).toBeChecked();
    const saved = page.waitForResponse(
      (response) => response.url().endsWith("/renewal-list") && response.ok(),
    );
    await keep.click();
    await saved;
    await expect(page.getByText(/^Locked on /)).toBeVisible();
    await expect(page.getByText("Stops at renewal")).toBeVisible();
  });

  test("a plan that covers fewer workspaces than are in use locks the rest; the owner buys a slot and unlocks (renewing-lines.md)", async ({
    page,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 36");
    // A second workspace, more than Test Starter covers (staff allowed it on the free account for this).
    allowTwoWorkspaces(owner, true);
    // The page holds the account it read at sign-in: read again with the new limit.
    await page.reload();
    await goFromMenu(page, "Workspaces");
    await page.getByRole("button", { name: "Add workspace" }).click();
    await page.getByRole("dialog").getByRole("textbox", { name: "Name" }).fill("Test Business 37");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    allowTwoWorkspaces(owner, false);

    await goFromMenu(page, "Billing");
    await page.getByRole("link", { name: "Choose a plan" }).click();
    await page.getByRole("button", { name: "Subscribe" }).click();
    const checkout = page.getByRole("dialog");
    await expect(
      checkout.getByText(
        "You have 2 workspaces. This plan covers 1. Add 1 to keep them all.",
      ),
    ).toBeVisible();
    await expect(checkout.getByText("Locked when you pay. Nothing is deleted.")).toBeVisible();
    // The plan alone: the newer workspace is locked.
    await checkout.getByRole("button", { name: /^Pay/ }).click();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    const locked = page.getByRole("listitem").filter({ hasText: "Test Business 37" });
    await expect(page.getByRole("heading", { name: "Locked workspaces" })).toBeVisible();
    await expect(locked.getByRole("button", { name: "Unlock" })).toBeVisible();

    // Its own pages say so, with the way back to billing.
    await openWorkspaceMenu(page);
    await page.getByRole("menuitem", { name: /Test Business 37/ }).click();
    await expect(page.getByText(/^Test Business 37 is locked: /)).toBeVisible();
    await page.getByRole("link", { name: "Open billing" }).click();

    // No free place yet: unlocking is refused. A slot makes room.
    await page.getByRole("button", { name: "Unlock" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await page.getByRole("button", { name: "Add a workspace" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a workspace to your plan" });
    await dialog.getByRole("button", { name: /^Pay/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Not in use yet", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Unlock" }).click();
    await expect(page.getByRole("heading", { name: "Locked workspaces" })).toBeHidden();
    await expect(page.getByText("2 of 2", { exact: true })).toBeVisible();
  });

  test("a first purchase with an extra workspace in the same payment keeps every workspace (renewing-lines.md)", async ({
    page,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 38");
    allowTwoWorkspaces(owner, true);
    // The page holds the account it read at sign-in: read again with the new limit.
    await page.reload();
    await goFromMenu(page, "Workspaces");
    await page.getByRole("button", { name: "Add workspace" }).click();
    await page.getByRole("dialog").getByRole("textbox", { name: "Name" }).fill("Test Business 39");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    allowTwoWorkspaces(owner, false);

    await goFromMenu(page, "Billing");
    await page.getByRole("link", { name: "Choose a plan" }).click();
    await page.getByRole("button", { name: "Subscribe" }).click();
    const checkout = page.getByRole("dialog");
    await checkout.getByLabel("Extra workspaces").fill("1");
    // The API's total: the plan (349) and one workspace for the month (199).
    await checkout.getByRole("button", { name: /^Pay EGP\s548/ }).click();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    await expect(page.getByText("2 of 2", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Locked workspaces" })).toBeHidden();
    await expect(page.getByRole("heading", { name: /^Renewing on / })).toBeVisible();
  });

  test("in Arabic: subscribing and seeing the plan", async ({ page }, testInfo) => {
    await useArabic(page);
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 31", "ar");
    await goFromMenu(page, "الفواتير", "ar");
    await page.getByRole("link", { name: "اختار باقة" }).click();
    await page.getByRole("button", { name: "اشترك" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^ادفع/ }).click();
    await expect(page.getByRole("heading", { level: 2, name: "باقة الاختبار" })).toBeVisible();
    await expect(page.getByText("شغالة", { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });
});
