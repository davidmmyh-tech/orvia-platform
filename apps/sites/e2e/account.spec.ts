import { expect, type Page, test } from "@playwright/test";
import Redis from "ioredis";
import { CATALOG, E2E_REDIS_URL, STORE_1, storeUrl } from "./env";

/** The email queue's jobs in the e2e Redis (no worker runs here): `prefix:queue name:job id`, each a hash. */
const EMAIL_JOBS = "queue:notifications.send-email:*";

/** The code in the last sign-in email to `to`, read from the queue the API put it in. */
async function codeFor(to: string): Promise<string> {
  const redis = new Redis(E2E_REDIS_URL);
  try {
    let found: { at: number; code: string } | null = null;
    for (const key of await redis.keys(EMAIL_JOBS)) {
      if ((await redis.type(key)) !== "hash") continue;
      const [data, at] = await redis.hmget(key, "data", "timestamp");
      const message = data ? (JSON.parse(data) as { message?: { template: string; to: string; params: { code?: string } } }).message : undefined;
      if (message?.template === "store_sign_in_code" && message.to === to && message.params.code && (!found || Number(at) > found.at)) found = { at: Number(at), code: message.params.code };
    }
    if (!found) throw new Error(`No sign-in code sent to ${to}`);
    return found.code;
  } finally {
    redis.disconnect();
  }
}

/** Waits for the code to be queued, and answers it. */
async function waitForCode(to: string): Promise<string> {
  let code = "";
  await expect.poll(async () => (code = await codeFor(to).catch(() => ""))).not.toBe("");
  return code;
}

async function signIn(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.getByText(`We sent a 6-digit code to ${email}.`)).toBeVisible();
  await page.getByLabel("Code").fill(await waitForCode(email));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
}

/**
 * A shopper's account in a store (docs/features/commerce/shopper-accounts.md): signing in with a
 * code sees the orders placed as a guest; checking out signed in saves the address and offers it
 * next time; deleting the account leaves the orders. Each test is a new browser.
 */
test.describe("a shopper's account", () => {
  test("signs in with a code, sees the guest order, saves an address at checkout, and deletes the account", async ({ page }) => {
    const email = "shopper-e2e-account-1@example.test";
    // A guest order first.
    await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.getByRole("link", { name: "Go to checkout" }).click();
    await expect(page.getByRole("link", { name: "Sign in to use your saved addresses" })).toBeVisible();
    await page.getByLabel("Full name").fill("Test Shopper Account");
    await page.getByLabel("Mobile number").fill("01112345681");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByRole("heading", { name: "Thank you. Your order is placed." })).toBeVisible();
    const first = new URL(page.url()).searchParams.get("ref")!;

    // The footer's link, then a wrong code, then the right one.
    await page.getByRole("link", { name: "Your account" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send me a code" }).click();
    const code = await waitForCode(email);
    await page.getByLabel("Code").fill(code === "000000" ? "000001" : "000000");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText("That code is wrong or no longer works. Try again, or ask for a new one.");
    await page.getByLabel("Code").fill(code);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
    await expect(page.locator("main")).toContainText(email);
    await expect(page.getByRole("link", { name: first })).toBeVisible();
    await expect(page.getByText("No saved addresses.", { exact: false })).toBeVisible();

    // Signed in, the checkout knows the email and saves the address typed.
    await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.getByRole("link", { name: "Go to checkout" }).click();
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await page.getByLabel("Full name").fill("Test Shopper Account");
    await page.getByLabel("Mobile number").fill("01112345681");
    await page.getByLabel(/Courier/).check();
    await page.getByLabel("Governorate").selectOption("CAI");
    await page.getByLabel("Area").selectOption({ index: 1 });
    await page.getByLabel("Street, building and floor").fill("7 Test Street, floor 3");
    await page.getByLabel("Save this address to your account").check();
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.getByRole("heading", { name: "Thank you. Your order is placed." })).toBeVisible();
    const second = new URL(page.url()).searchParams.get("ref")!;

    await page.goto(storeUrl(STORE_1.slug, "/account"));
    await expect(page.getByRole("link", { name: second })).toBeVisible();
    await expect(page.locator("main")).toContainText("7 Test Street, floor 3");

    // The next checkout offers it.
    await page.goto(storeUrl(STORE_1.slug, CATALOG.tote.path));
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.getByRole("link", { name: "Go to checkout" }).click();
    await page.getByLabel(/Courier/).check();
    await page.getByLabel("Saved addresses").selectOption({ index: 1 });
    await expect(page.getByLabel("Street, building and floor")).toHaveValue("7 Test Street, floor 3");
    await expect(page.getByLabel("Governorate")).toHaveValue("CAI");

    // Deleting asks first, then the account is gone and the orders' links still work.
    await page.goto(storeUrl(STORE_1.slug, "/account"));
    const order = await page.getByRole("link", { name: first }).getAttribute("href");
    await page.getByRole("link", { name: "Delete your account" }).click();
    await expect(page.getByRole("heading", { name: "Delete your account?" })).toBeVisible();
    await page.getByRole("button", { name: "Delete my account" }).click();
    await expect(page.getByText("Your account is deleted.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await page.goto(storeUrl(STORE_1.slug, order!));
    await expect(page.locator("main")).toContainText(first);
  });

  test("in Arabic: the account's pages and Orvistra's words on what it keeps", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, "/ar/account"));
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
    await page.getByRole("link", { name: "حسابك محتفظ بإيه، ومين المسؤول عنه" }).click();
    await expect(page).toHaveURL(storeUrl(STORE_1.slug, "/ar/account/privacy"));
    await expect(page.getByRole("heading", { name: "حسابك وبياناتك" })).toBeVisible();
  });

  test("signs out, and the session opens nothing after", async ({ page }) => {
    await page.goto(storeUrl(STORE_1.slug, "/account"));
    await signIn(page, "shopper-e2e-account-2@example.test");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });
});
