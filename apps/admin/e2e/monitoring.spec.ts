import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { ADMIN_FILE } from "./env";

const admin = () => JSON.parse(readFileSync(ADMIN_FILE, "utf8")) as { username: string; password: string };

async function signIn(page: Page, password = admin().password) {
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill(admin().username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("an admin sees the server's live numbers, and a failed sign-in in its logs", async ({ page, browser }) => {
  // A wrong password, on another device: the API logs it as a warning.
  const other = await (await browser.newContext()).newPage();
  await signIn(other, "not-the-password-1");
  await expect(other.getByRole("alert")).toBeVisible();

  await signIn(page);
  await expect(page).toHaveURL(/\/monitoring$/);
  await expect(page.getByRole("heading", { level: 1, name: "Server monitoring" })).toBeVisible();
  // The first sample comes within 5 seconds of the API's start.
  await expect(page.getByRole("img", { name: /^CPU: now / })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("rowheader", { name: "Heap use" })).toBeVisible();

  await page.getByRole("link", { name: "Logs" }).click();
  await expect(page).toHaveURL(/\/monitoring\/logs$/);
  await page.getByLabel("Search logs").fill("auth.staff_login_failed");
  const line = page.getByRole("row", { name: /Staff login failed/ }).first();
  await expect(line).toBeVisible();
  await expect(page.getByText("not-the-password-1")).toHaveCount(0);
});
