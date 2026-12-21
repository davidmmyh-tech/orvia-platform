import { readFileSync } from "node:fs";
import { expect, test } from "./test";
import { goFromMenu, openUserMenu, PASSWORD, signOut, signUpAndVerify, useArabic } from "./journeys";
import { emailTo, linkIn, uniqueEmail } from "./outbox";

test.describe("deleting accounts and users (docs/features/customer-accounts/deleting-accounts-and-users.md)", () => {
  test("an owner exports, deletes the account, sees it stop, then cancels", async ({ page }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 20");
    await openUserMenu(page);
    await page.getByRole("menuitem", { name: "Account settings" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Account settings" })).toBeVisible();

    // The export is prepared by the worker; the page offers it once it is ready.
    await page.getByRole("button", { name: "Export data" }).click();
    await expect(page.getByText("We're preparing your export.")).toBeVisible();
    const link = page.getByRole("link", { name: /^Download \(/ });
    await expect(link).toBeVisible({ timeout: 30_000 });
    const download = page.waitForEvent("download");
    await link.click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^orvistra-export-\d{4}-\d{2}-\d{2}\.zip$/);
    expect(readFileSync((await file.path())!).subarray(0, 2).toString()).toBe("PK");

    await page.getByRole("button", { name: "Delete account" }).click();
    await expect(page.getByText("Your Orvistra user and sign-in are deleted with it.")).toBeVisible();
    await page.getByRole("dialog").getByLabel("Your password").fill(PASSWORD);
    await page.getByRole("dialog").getByRole("button", { name: "Delete account" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "This account is being deleted" })).toBeVisible();
    expect((await emailTo(owner, "account_deletion_started")).subject).toBe("Your Orvistra account will be deleted");

    // Nothing else opens while it is scheduled.
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Your account is being deleted" })).toBeVisible();
    await page.getByRole("link", { name: "Review or cancel" }).click();
    await page.getByRole("button", { name: "Cancel deletion" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Test Business 20" })).toBeVisible();
  });

  test("in Arabic: a member deletes their own user and is signed out", async ({ page }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    const member = uniqueEmail(testInfo, "member");
    await signUpAndVerify(page, owner, "Test Business 21");
    await goFromMenu(page, "Members");
    await page.getByRole("button", { name: "Invite someone" }).click();
    await page.getByLabel("Their email").fill(member);
    await page.getByRole("checkbox", { name: "Test Business 21" }).click();
    await page.getByRole("button", { name: "Send invite" }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await signOut(page);

    await useArabic(page);
    await page.goto(linkIn(await emailTo(member, "invite")));
    await page.getByLabel("اسمك").fill("Test Member");
    await page.getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
    await page.getByLabel("أكّد كلمة المرور").fill(PASSWORD);
    await page.getByRole("button", { name: "انضم" }).click();
    await expect(page).toHaveURL(/\/w\//);

    await page.goto("/settings/profile");
    await page.getByRole("button", { name: "احذف المستخدم بتاعي" }).click();
    await expect(page.getByText("المستخدم بتاعك ودخولك على أورفيسترا هيتحذفوا دلوقتي، وهيتسجّل خروجك من كل الأجهزة.")).toBeVisible();
    await page.getByRole("dialog").getByLabel("كلمة المرور", { exact: true }).fill(PASSWORD);
    await page.getByRole("dialog").getByRole("button", { name: "احذف المستخدم بتاعي" }).click();

    await expect(page).toHaveURL(/\/sign-in\?/);
    await expect(page.getByText("المستخدم بتاعك اتحذف، وسجّلنا خروجك. شكرًا إنك اشتغلت معانا.")).toBeVisible();
    expect((await emailTo(member, "user_deleted")).subject).toBe("المستخدم بتاعك في أورفيسترا اتحذف");
  });
});
