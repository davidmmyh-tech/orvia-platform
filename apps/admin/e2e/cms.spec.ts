import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { ADMIN_FILE, API_PORT } from "./env";

const admin = () => JSON.parse(readFileSync(ADMIN_FILE, "utf8")) as { username: string; password: string };

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill(admin().username);
  await page.getByLabel("Password", { exact: true }).fill(admin().password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/monitoring$/);
}

const published = async (page: Page) => {
  const res = await page.request.get(`http://localhost:${API_PORT}/v1/content/published`);
  return ((await res.json()) as { data: { contact: { title: { en: string; ar: string } } } }).data;
};

test("staff edit the contact page's English and Arabic content, publish it, and roll it back", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Content" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Content" })).toBeVisible();

  const row = page.getByRole("row", { name: /Contact page/ });
  await expect(row.getByText("Published")).toBeVisible();
  await row.getByRole("link", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/cms\/contact$/);

  // Start from whatever is there, so a retry (or a second run on the same database) passes too.
  const versions = page.getByRole("listitem").filter({ hasText: /^Version \d+/ });
  await expect(versions.first()).toBeVisible();
  const numberOf = (text: string | null) => Number(/Version (\d+)/.exec(text ?? "")![1]);
  const liveBefore = numberOf(await versions.filter({ has: page.getByText("Live", { exact: true }) }).textContent());
  const latest = Math.max(...(await versions.allTextContents()).map(numberOf));
  const titleBefore = (await published(page)).contact.title;

  const title = `Talk to us ${Date.now().toString(36)}`;
  // Sections stay locked until you open them, one at a time.
  await page.getByRole("button", { name: "Edit Main text" }).click();
  await page.getByRole("textbox", { name: "Title (English)", exact: true }).fill(title);
  await page.getByRole("textbox", { name: "Title (Arabic)", exact: true }).fill("تحدث إلينا");
  await page.getByRole("button", { name: "Done with Main text" }).click();
  await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
  await page.getByRole("button", { name: "Save draft" }).click();
  // The form's own status line: the Orvia loader is a status too, while the versions reload.
  const draftStatus = page.locator("form").getByRole("status");
  await expect(draftStatus).toHaveText("This draft has changes that aren't live yet.");

  // Saved, not live yet.
  expect((await published(page)).contact.title.en).not.toBe(title);

  await page.getByRole("button", { name: "Publish" }).click();
  await expect(draftStatus).toHaveText("The draft matches what is live.");
  await expect(page.getByRole("listitem").filter({ hasText: `Version ${latest + 1}` }).getByText("Live")).toBeVisible();
  expect((await published(page)).contact.title).toEqual({ en: title, ar: "تحدث إلينا" });

  // Roll back to the version that was live before.
  await page.getByRole("listitem").filter({ hasText: `Version ${liveBefore}` }).getByRole("button", { name: "Publish again" }).click();
  await page.getByRole("button", { name: `Publish version ${liveBefore}` }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `Version ${latest + 2}` }).getByText(`Copy of version ${liveBefore}`)).toBeVisible();
  await page.getByRole("button", { name: "Edit Main text" }).click();
  await expect(page.getByRole("textbox", { name: "Title (English)", exact: true })).toHaveValue(titleBefore.en);
  await page.getByRole("button", { name: "Cancel" }).click();
  expect((await published(page)).contact.title).toEqual(titleBefore);

  // The landing refresh is queued (no worker runs in e2e).
  await page.getByRole("link", { name: "All content" }).click();
  await expect(page.getByRole("heading", { name: "Landing refreshes" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Queued" }).first()).toBeVisible();
});
