import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ADMIN_FILE } from "./env";

const admin = () => JSON.parse(readFileSync(ADMIN_FILE, "utf8")) as { username: string; password: string };

/** docs/features/social-analytics.md, Admin monitoring and controls. What the numbers hold and the import itself are covered by the API's integration tests; an empty install has no channel. */
test("an admin sees social analytics on the AI page: the histories, the reads, what is stored, and that no history failed", async ({ page }, testInfo) => {
  await page.goto("/login");
  await page.getByLabel("Username", { exact: true }).fill(admin().username);
  await page.getByLabel("Password", { exact: true }).fill(admin().password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/monitoring$/);
  await page.getByRole("link", { name: "AI", exact: true }).click();

  await expect(page.getByRole("heading", { level: 2, name: "Social analytics" })).toBeVisible();
  for (const label of ["Histories waiting", "Histories brought in", "Histories failed", "Channels not read for over 24 hours", "Reads that worked", "Channel posts stored", "Size of the pictures"]) await expect(page.getByRole("group", { name: label })).toBeVisible();
  await expect(page.getByText("No history failed.")).toBeVisible();
  await page.getByRole("heading", { level: 2, name: "Social analytics" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("social-analytics.png"), fullPage: true });
});
