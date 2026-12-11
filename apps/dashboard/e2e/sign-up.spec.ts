import { expect, test } from "./test";
import { signIn, signUpAndVerify, useArabic } from "./journeys";
import { emailTo, linkIn, uniqueEmail } from "./outbox";

test.describe("sign up and sign in (docs/features/customer-accounts/sign-up-and-sign-in.md)", () => {
  test("a new owner signs up, confirms the email, and lands in their first workspace", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, email, "Test Business 1");

    // `/` opens the workspace just used.
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Test Business 1" })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/sign-in\?redirect=/);

    await signIn(page, email);
    await expect(page.getByRole("heading", { level: 1, name: "Test Business 1" })).toBeVisible();
  });

  test("a used link offers a new one instead of signing in", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, email, "Test Business 2");
    const link = linkIn(await emailTo(email, "verify_email"));

    await page.getByRole("button", { name: "Sign out" }).click();
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "This link doesn't work anymore" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
  });

  test("a signed-out visitor goes to sign-in, then back to the page they asked for", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, email, "Test Business 3");
    await page.getByRole("button", { name: "Sign out" }).click();

    await page.goto("/settings/profile");
    await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fsettings%2Fprofile/);
    await signIn(page, email);
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await expect(page.getByRole("heading", { level: 1, name: "Your profile" })).toBeVisible();
  });

  test("in Arabic: pages, email and the new account all use Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    const email = uniqueEmail(testInfo, "owner");
    await page.goto("/sign-up");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");

    await signUpAndVerify(page, email, "Test Business 4", "ar");
    const sent = await emailTo(email, "verify_email");
    expect(sent.subject).toBe("أكّد بريدك الإلكتروني في أورفيا");
    expect(sent.html).toContain('dir="rtl"');

    await page.goto("/settings/profile");
    await expect(page.getByRole("heading", { level: 1, name: "ملفك الشخصي" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "اللغة" })).toHaveText("العربية");
  });
});
