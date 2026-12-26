import { runSql } from "@orvistra/testing/e2e";
import type { Page } from "@playwright/test";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { expect, test } from "./test";
import { goFromMenu, openWorkspaceMenu, signIn, signOut, signUp, signUpAndVerify, useArabic } from "./journeys";
import { emailTo, linkIn, uniqueEmail } from "./outbox";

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

/** From the billing page to customising the test package: its card, then the page where it is paid for. */
async function choosePlan(page: Page): Promise<void> {
  await goFromMenu(page, "Billing");
  await page.getByRole("main").getByRole("link", { name: "Choose a plan" }).click();
  await page.getByRole("link", { name: "Choose Test Starter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Customize your plan" })).toBeVisible();
}

/** Subscribes to the test package, the plan alone. */
async function subscribe(page: Page): Promise<void> {
  await choosePlan(page);
  await page.getByRole("button", { name: /^Pay EGP\s349$/ }).click();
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
    await expect(page.getByRole("heading", { level: 3, name: "Free" })).toBeVisible();
    await choosePlan(page);
    await expect(page.getByText("This is a test payment: no money is taken.")).toBeVisible();
    await page.getByRole("button", { name: /^Pay/ }).click();

    await expect(page.getByRole("heading", { level: 3, name: "Test Starter" })).toBeVisible();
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
    await subscribe(page);
    await expect(page.getByRole("group", { name: "Workspaces" }).getByText("1 of 1", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("banner").getByRole("button", { name: /^AI credits: / }),
    ).toBeVisible();

    await goFromMenu(page, "Workspaces");
    await expect(page.getByRole("link", { name: "Buy more" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add workspace" })).toBeHidden();
  });

  test("at the limit the owner adds a workspace from Buy more, paid today for the days left, adds a second workspace, and stops paying for it at renewal (renewing-lines.md)", async ({
    page,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 34");
    await subscribe(page);

    await goFromMenu(page, "Workspaces");
    await page.getByRole("link", { name: "Buy more" }).click();
    const today = page.getByRole("region", { name: "Today" });
    await expect(today.getByText("Nothing to pay today.")).toBeVisible();
    await page.getByRole("spinbutton", { name: "Extra workspaces" }).fill("1");
    await page.getByRole("spinbutton", { name: "Extra workspaces" }).press("Enter");
    // The whole period is left: the full month's 199 today, and the next payment apart from it.
    await expect(today.getByText(/^\+1 workspace, for the days left: 3\d$/)).toBeVisible();
    await expect(page.getByText(/^Your next payment: EGP\s548, by /)).toBeVisible();
    await expect(page.getByText("This is a test payment: no money is taken.")).toBeVisible();
    await page.getByRole("button", { name: /^Pay EGP\s199$/ }).click();
    await expect(page.getByText("Paid. What you added is ready to use.")).toBeVisible();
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
    await expect(page.getByText(/^EGP\s548$/)).toBeVisible();
    await page.getByRole("link", { name: "Customize your plan" }).click();
    const keep = page.getByRole("switch", { name: "Test Business 35" });
    await expect(keep).toBeChecked();
    const saved = page.waitForResponse(
      (response) => response.url().endsWith("/renewal-list") && response.ok(),
    );
    await keep.click();
    await saved;
    await expect(page.getByText(/^Locked on /)).toBeVisible();
    await expect(page.getByText(/^Your next payment: EGP\s349, by /)).toBeVisible();
    await page.getByRole("link", { name: "Back to billing" }).click();
    await expect(page.getByText(/^Locked on .+, nothing deleted: Test Business 35$/)).toBeVisible();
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

    await choosePlan(page);
    await expect(page.getByText("Add 1 to keep them all.")).toBeVisible();
    await expect(page.getByText("Locked when you pay. Nothing is deleted.")).toBeVisible();
    // The plan alone: the newer workspace is locked.
    await page.getByRole("button", { name: /^Pay/ }).click();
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
    await page.getByRole("link", { name: "Customize your plan" }).click();
    const places = page.getByRole("spinbutton", { name: "Extra workspaces" });
    await places.fill("1");
    await places.press("Enter");
    await page.getByRole("button", { name: /^Pay EGP\s199$/ }).click();
    await expect(page).toHaveURL(/\/billing$/);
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

    await choosePlan(page);
    await page.getByRole("spinbutton", { name: "Extra workspaces" }).fill("1");
    await page.getByRole("spinbutton", { name: "Extra workspaces" }).press("Enter");
    // The API's total: the plan (349) and one workspace for the month (199).
    await page.getByRole("button", { name: /^Pay EGP\s548$/ }).click();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    await expect(page.getByText("2 of 2", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Locked workspaces" })).toBeHidden();
    // The next payment asks for the same.
    await expect(page.getByText(/^EGP\s548$/)).toBeVisible();
  });

  test("a plan customised on the landing goes through sign-up and the email link on another device: one payment, its receipt, and the next period's change (customize-a-plan.md)", async ({
    page,
    browser,
  }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    // What the landing's button carries: numbers of things. A price in the address means nothing.
    const search = "?plan=e2e-starter&period=month_1&workspaces=1&blocks=2&total=1";
    await page.goto(`/sign-up${search}`);
    // The plan 349, one workspace 199, 1,000 credits at 149 each 500: the API's total, beside the form.
    const chosen = page.getByRole("region", { name: "The plan you chose" });
    await expect(chosen.getByText("Test Starter, 1 month")).toBeVisible();
    await expect(chosen.getByText(/^EGP\s846$/)).toBeVisible();
    await signUp(page, owner, "Test Business 41", "en", search);
    const link = linkIn(await emailTo(owner, "verify_email"));

    // The email is opened on another device, which knows nothing of the first one.
    const other = await browser.newContext();
    const phone = await other.newPage();
    await phone.goto(link);
    await expect(phone.getByRole("heading", { level: 1, name: "Pay for your plan" })).toBeVisible();
    await expect(phone.getByText("+1 workspace").first()).toBeVisible();
    await expect(phone.getByRole("button", { name: /^Pay EGP\s846$/ })).toBeEnabled();

    // Left before paying: billing keeps the choice, at the API's price, until it is paid.
    await phone.getByRole("link", { name: "Back to billing" }).click();
    await expect(phone.getByRole("heading", { name: "Finish your plan" })).toBeVisible();
    await expect(phone.getByText(/It comes to EGP\s846 today\.$/)).toBeVisible();
    await phone.getByRole("link", { name: "Continue", exact: true }).click();
    await expect(phone.getByRole("spinbutton", { name: "Extra monthly credits" })).toHaveValue("1,000");
    await phone.getByRole("button", { name: /^Pay EGP\s846$/ }).click();
    await expect(phone.getByText("Active", { exact: true })).toBeVisible();
    await expect(phone.getByRole("heading", { name: "Finish your plan" })).toBeHidden();
    // The package's 500 and the 1,000 added, granted together; the next payment is the same amount.
    await expect(phone.getByText("1,500 left of 1,500")).toBeVisible();
    await expect(phone.getByText(/^EGP\s846$/)).toBeVisible();

    // The receipt's parts add up to what was paid.
    await phone.getByRole("link", { name: "Payments and receipts" }).click();
    await phone.getByRole("link", { name: /20\d\d-/ }).first().click();
    await expect(phone.getByText(/^EGP\s846$/)).toBeVisible();
    await expect(phone.getByText(/^EGP\s298$/)).toBeVisible();

    // 500 credits fewer from the next period: nothing to pay today, nothing changes now.
    await goFromMenu(phone, "Billing");
    await phone.getByRole("link", { name: "Customize your plan" }).click();
    const credits = phone.getByRole("spinbutton", { name: "Extra monthly credits" });
    await expect(credits).toHaveValue("1,000");
    await credits.press("ArrowDown");
    await expect(phone.getByText(/^Your next payment: EGP\s697, by /)).toBeVisible();
    await expect(phone.getByText("Nothing to pay today.")).toBeVisible();
    await phone.getByRole("button", { name: "Save changes" }).click();
    await expect(phone.getByText("Saved. It starts with your next payment.")).toBeVisible();
    await expect(phone.getByText(/^EGP\s697$/)).toBeVisible();
    await expect(phone.getByText("1,500 left of 1,500")).toBeVisible();

    // Paid ahead, the plan is fixed until the period starts, and the page says so.
    await phone.getByRole("button", { name: "Pay for the next period" }).click();
    await expect(phone.getByRole("heading", { name: /^Your next period is paid\./ })).toBeVisible();
    await phone.goto(`${phone.url().replace(/\?.*$/, "")}/customize`);
    await expect(phone.getByText(/^Your next period is paid, so your plan stays as it is/)).toBeVisible();
    await other.close();
  });

  test("a plan chosen on the landing by someone who has an account: logging in goes on to pay; a changed address is said calmly (customize-a-plan.md)", async ({ page }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 43");
    await signOut(page);
    await page.goto("/sign-in?plan=e2e-gone&period=month_1");
    await expect(page.getByText(/^This plan isn't on sale as you chose it/)).toBeVisible();

    await page.goto("/sign-in?plan=e2e-starter&period=month_1&workspaces=1");
    await expect(page.getByRole("region", { name: "The plan you chose" }).getByText(/^EGP\s548$/)).toBeVisible();
    await signIn(page, owner);
    await expect(page.getByRole("heading", { level: 1, name: "Pay for your plan" })).toBeVisible();
    await page.getByRole("button", { name: /^Pay EGP\s548$/ }).click();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();

    // Signed in with a live plan: the same link is a change of plan, never a second purchase.
    await page.goto("/sign-up?plan=e2e-starter&period=month_1&workspaces=1");
    await expect(page.getByRole("heading", { level: 1, name: "Customize your plan" })).toBeVisible();
    await expect(page.getByText("Nothing to pay today.")).toBeVisible();
  });

  test("customising in Arabic on a phone: the total and the pay button stay in view", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 42", "ar");
    await goFromMenu(page, "الفواتير", "ar");
    await page.getByRole("main").getByRole("link", { name: "اختار باقة" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("link", { name: "اختار باقة الاختبار" }).click();
    await page.getByRole("spinbutton", { name: "مساحات عمل زيادة" }).press("ArrowUp");
    await page.getByRole("spinbutton", { name: "رصيد زيادة كل شهر" }).press("ArrowUp");
    // 349 + 199 + 149, on the button without scrolling to it.
    const pay = page.getByRole("button", { name: /^ادفع.*697/ });
    await expect(pay).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("500 رصيد زيادة كل شهر").first()).toBeAttached();
    // Nothing runs off the side of a phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("in Arabic: subscribing and seeing the plan", async ({ page }, testInfo) => {
    await useArabic(page);
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 31", "ar");
    await goFromMenu(page, "الفواتير", "ar");
    await page.getByRole("main").getByRole("link", { name: "اختار باقة" }).click();
    await page.getByRole("link", { name: "اختار باقة الاختبار" }).click();
    await page.getByRole("button", { name: /^ادفع/ }).click();
    await expect(page.getByRole("heading", { level: 3, name: "باقة الاختبار" })).toBeVisible();
    await expect(page.getByText("شغالة", { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });
});
