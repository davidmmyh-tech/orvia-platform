import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { ADMIN_FILE } from "./env";

const admin = () => JSON.parse(readFileSync(ADMIN_FILE, "utf8")) as { username: string; password: string };

async function signIn(page: Page, username: string, password: string, labels = { username: "Username", password: "Password", submit: "Sign in" }) {
  await page.getByLabel(labels.username, { exact: true }).fill(username);
  await page.getByLabel(labels.password).fill(password);
  await page.getByRole("button", { name: labels.submit }).click();
}

test("signed out, you are sent to sign-in and back to the page you asked for", async ({ page }) => {
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/login\?redirect=%2Fstaff$/);

  await signIn(page, admin().username, "not-the-password-1");
  await expect(page.getByRole("alert")).toHaveText("That username and password don't match. Check them and try again.");

  await signIn(page, admin().username, admin().password);
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByRole("heading", { level: 1, name: "Staff" })).toBeVisible();
});

test("an admin creates an editor, who signs in in Arabic and cannot see Staff", async ({ page, browser }) => {
  await page.goto("/login");
  await signIn(page, admin().username, admin().password);
  await page.getByRole("link", { name: "Staff" }).click();

  const editor = `test-editor-${Date.now().toString(36)}`;
  await page.getByRole("button", { name: "Add staff member" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Test Editor");
  await page.getByLabel("Username", { exact: true }).fill(editor);
  await page.getByRole("button", { name: "Create account" }).click();
  const password = (await page.getByTestId("generated-password").textContent())!;
  expect(password).toHaveLength(16);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("cell", { name: editor })).toBeVisible();

  // The editor, on their own device, in Arabic.
  const editorPage = await (await browser.newContext()).newPage();
  await editorPage.goto("/login");
  await editorPage.getByRole("button", { name: "Language" }).click();
  await expect(editorPage.locator("html")).toHaveAttribute("dir", "rtl");
  await signIn(editorPage, editor, password, { username: "اسم المستخدم", password: "كلمة المرور", submit: "تسجيل الدخول" });
  await expect(editorPage).toHaveURL(/\/monitoring$/);
  await expect(editorPage.getByRole("link", { name: "الفريق الداخلي" })).toHaveCount(0);
  await editorPage.goto("/staff");
  await expect(editorPage).toHaveURL(/\/monitoring$/);

  // Disabling the editor ends their session: the next page they open sends them to sign-in.
  await page.getByRole("row", { name: new RegExp(editor) }).getByRole("button", { name: "Disable" }).click();
  await expect(page.getByRole("row", { name: new RegExp(editor) }).getByText("Disabled")).toBeVisible();
  await editorPage.reload();
  await expect(editorPage).toHaveURL(/\/login/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
