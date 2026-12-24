import { expect, test } from "./test";
import { expectHome, signUp, useArabic } from "./journeys";
import { emailTo, linkIn, uniqueEmail } from "./outbox";

/**
 * What the owner "types" about the business. The simulated model repeats the message it is given,
 * so a description that is JSON comes back as the model's answer and fills the brief.
 */
const DESCRIPTION = JSON.stringify({
  business: { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" },
  products: [{ name: "Classic tote", description: "A large leather tote", difference: "Stitched by hand" }],
  audience: { who: "Gift buyers", why: "A gift that lasts", language: "both", dialect: "egyptian" },
  voice: { tones: ["warm", "premium"], emoji: "few" },
});

/** A logo in two colours, blue and orange, on white: its colours can be taken in one click. */
const LOGO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAQklEQVRIiWP4T2PAQDcL5BzWUxXDwKgF/0eD6P9oKmKAZYjRjCY3/IsKWgEGGOPrPG6qYhgYteD/4Ami/zQCNLcAAAVuT7998+t2AAAAAElFTkSuQmCC",
  "base64",
);

/** docs/features/onboarding.md */
test.describe("onboarding a new account", () => {
  test("the owner meets the team, prepares the business, the brand and the store address, then lands on the Team lead's chat", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const email = uniqueEmail(testInfo, "owner");
    await signUp(page, email, "Test Business 98");
    await page.goto(linkIn(await emailTo(email, "verify_email")));

    // Step 1. Every other page of the workspace leads back here, and no menu leads away.
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}\/onboarding/);
    const workspaceId = /\/w\/([0-9a-f-]{36})/.exec(page.url())![1]!;
    await expect(page.getByRole("heading", { level: 1, name: "Meet your team" })).toBeVisible();
    await expect(page.getByText("Step 1 of 4")).toBeVisible();
    await expect(page.getByRole("button", { name: "Your brand: Comes after the steps before it" })).toBeDisabled();
    await expect(page.getByRole("link", { name: "Dashboard", exact: true })).toHaveCount(0);
    await page.goto(`/w/${workspaceId}/campaigns`);
    await expect(page).toHaveURL(new RegExp(`/w/${workspaceId}/onboarding`));
    await page.screenshot({ path: testInfo.outputPath("team.png") });
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 2: the brief's own screen, the same as on its page: one box, and the team fills the brief from it.
    await expect(page.getByRole("heading", { level: 1, name: "Prepare your workspace" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
    await page.getByLabel("Your business, in your own words").fill(DESCRIPTION);
    await page.getByRole("button", { name: "Fill my brief" }).click();
    await expect(page.getByText("Your team filled your brief")).toBeVisible();
    await expect(page.getByRole("region", { name: "The business" }).getByText("Handmade leather bags")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("brief.png") });
    await page.getByRole("button", { name: "Next" }).click();

    // Step 3: the brand. The same start as the brand page: the logo, and the colours come from it.
    await expect(page.getByRole("heading", { level: 1, name: "Your brand" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Add your main logo and a main colour to go on." })).toBeVisible();
    // One place for the logo, as on the brand page: its colours are set from it.
    await page.getByRole("group", { name: "Add your logo" }).locator('input[type="file"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: LOGO });
    await expect(page.getByText("Your colours are set from your logo")).toBeVisible();
    // The upload is its own place: it fills neither of the brand's two logos.
    await expect(page.getByRole("img", { name: "Your logo now" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Logos" }).getByRole("img", { name: "Main logo" })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("brand.png"), fullPage: true });
    const colors = page.getByRole("region", { name: "Colours" });
    await expect(colors.getByText("Main", { exact: true })).toBeVisible();
    await expect(colors.getByText("Accent", { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("brand.png") });
    await page.getByRole("button", { name: "Next" }).click();

    // Step 4: the store's address.
    await page.getByLabel("Address", { exact: true }).fill("test-store-98");
    await expect(page.getByText("This address is free.")).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    await page.getByRole("button", { name: "Next" }).click();

    // The end: the Team lead's chat is the workspace's home from now on.
    await expect(page.getByRole("heading", { level: 1, name: "Your workspace is ready" })).toBeVisible();
    await page.getByRole("button", { name: "Open the chat" }).click();
    await expectHome(page, "Test Business 98");
    await expect(page.getByRole("link", { name: "Chat", exact: true })).toHaveAttribute("aria-current", "page");
    // The summary that was the home is the Dashboard; onboarding is over and stays so.
    await page.getByRole("link", { name: "Dashboard", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/w/${workspaceId}/dashboard$`));
    await page.goto(`/w/${workspaceId}/onboarding`);
    await expectHome(page, "Test Business 98");
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    const email = uniqueEmail(testInfo, "owner");
    await signUp(page, email, "Test Business 99", "ar");
    await page.goto(linkIn(await emailTo(email, "verify_email")));
    await expect(page.getByRole("heading", { level: 1, name: "اتعرّف على فريقك" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.screenshot({ path: testInfo.outputPath("team-ar.png") });
    await page.getByRole("button", { name: "كمّل" }).click();
    await expect(page.getByText("خطوة 2 من 4")).toBeVisible();
  });
});
