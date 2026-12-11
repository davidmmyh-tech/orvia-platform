import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { ADMIN_FILE, API_PORT } from "./env";

const admin = () => JSON.parse(readFileSync(ADMIN_FILE, "utf8")) as { username: string; password: string };

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill(admin().username);
  await page.getByLabel("Password").fill(admin().password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/monitoring$/);
}

const published = async (page: Page) => {
  const res = await page.request.get(`http://localhost:${API_PORT}/v1/content/published`);
  return ((await res.json()) as { data: { contact: { title: { en: string; ar: string } } } }).data;
};

test("staff edit the contact page in English and Arabic, publish it, and roll it back", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Content" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Content" })).toBeVisible();

  const row = page.getByRole("row", { name: /Contact page/ });
  await expect(row.getByText("Published")).toBeVisible();
  await row.getByRole("link", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/cms\/contact$/);

  const title = `Talk to us ${Date.now().toString(36)}`;
  // Sections stay locked until you open them, one at a time.
  await page.getByRole("button", { name: "Edit Main text" }).click();
  await page.getByRole("textbox", { name: "Title (English)", exact: true }).fill(title);
  await page.getByRole("textbox", { name: "Title (Arabic)", exact: true }).fill("تحدث إلينا");
  await page.getByRole("button", { name: "Done with Main text" }).click();
  await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status")).toHaveText("This draft has changes that aren't live yet.");

  // Saved, not live yet.
  expect((await published(page)).contact.title.en).not.toBe(title);

  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("status")).toHaveText("The draft matches what is live.");
  await expect(page.getByRole("listitem").filter({ hasText: "Version 2" }).getByText("Live")).toBeVisible();
  expect((await published(page)).contact.title).toEqual({ en: title, ar: "تحدث إلينا" });

  // Roll back to the seeded version.
  await page.getByRole("listitem").filter({ hasText: "Version 1" }).getByRole("button", { name: "Publish again" }).click();
  await page.getByRole("button", { name: "Publish version 1" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Version 3" }).getByText("Copy of version 1")).toBeVisible();
  await page.getByRole("button", { name: "Edit Main text" }).click();
  await expect(page.getByRole("textbox", { name: "Title (English)", exact: true })).toHaveValue("Contact us");
  await page.getByRole("button", { name: "Cancel" }).click();
  expect((await published(page)).contact.title.en).toBe("Contact us");

  // The landing refresh is queued (no worker runs in e2e).
  await page.getByRole("link", { name: "All content" }).click();
  await expect(page.getByRole("heading", { name: "Landing refreshes" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Queued" }).first()).toBeVisible();

  // The same screens in Arabic.
  await page.getByRole("button", { name: "Language" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1, name: "المحتوى" })).toBeVisible();
  await page.getByRole("row", { name: /صفحة التواصل/ }).getByRole("link", { name: "تحرير" }).click();
  await page.getByRole("button", { name: "تعديل النص الرئيسي" }).click();
  await expect(page.getByRole("textbox", { name: "العنوان (العربية)", exact: true })).toHaveAttribute("dir", "rtl");
});
