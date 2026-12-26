import { expect, test } from "./test";
import { PASSWORD, signIn, signOut, signUpAndVerify, expectHome } from "./journeys";
import { emailTo, linkIn, uniqueEmail } from "./outbox";

const NEW_PASSWORD = "test-owner-password-2";

test.describe("passwords (docs/features/customer-accounts/sign-up-and-sign-in.md)", () => {
  test("a forgotten password is reset from the email link, and the old one stops working", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, email, "Test Business 5");
    await signOut(page);

    await page.getByRole("link", { name: "Forgot your password?" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send link" }).click();
    await expect(page.getByText(`If an account uses ${email}, a link is on its way.`)).toBeVisible();

    await page.goto(linkIn(await emailTo(email, "password_reset")));
    await page.getByLabel("New password").fill(NEW_PASSWORD);
    await page.getByLabel("Confirm password").fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Save password" }).click();

    await expect(page).toHaveURL(/\/sign-in\?notice=password-changed$/);
    await expect(page.getByText("Your password was changed. Sign in with the new one.")).toBeVisible();
    await signIn(page, email, PASSWORD);
    await expect(page.getByText("That email and password don't match.", { exact: false })).toBeVisible();
    await signIn(page, email, NEW_PASSWORD);
    await expectHome(page, "Test Business 5");
  });

  test("a plan chosen before forgetting the password is still there after it", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, email, "Test Business 7");
    await signOut(page);
    await page.goto("/sign-in?plan=starter&period=month_1&workspaces=1");
    await page.getByRole("link", { name: "Forgot your password?" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send link" }).click();
    await page.goto(linkIn(await emailTo(email, "password_reset")));
    await page.getByLabel("New password").fill(NEW_PASSWORD);
    await page.getByLabel("Confirm password").fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page).toHaveURL(/\/sign-in\?.*plan=starter/);
    await signIn(page, email, NEW_PASSWORD);
    await expect(page).toHaveURL(/\/billing\/customize\?.*plan=starter.*workspaces=1/);
  });

  test("the profile changes the password; a wrong current one shows under its field", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, email, "Test Business 6");
    await page.goto("/settings/profile");

    await page.getByRole("button", { name: "Change password" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Current password").fill("not-the-password-1");
    await dialog.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
    await dialog.getByLabel("Confirm new password").fill(NEW_PASSWORD);
    await dialog.getByRole("button", { name: "Change password" }).click();
    await expect(dialog.getByText("That password isn't right.")).toBeVisible();

    await dialog.getByLabel("Current password").fill(PASSWORD);
    await dialog.getByRole("button", { name: "Change password" }).click();
    await expect(dialog.getByText("Your password is changed.", { exact: false })).toBeVisible();
    await emailTo(email, "password_changed");
  });
});
