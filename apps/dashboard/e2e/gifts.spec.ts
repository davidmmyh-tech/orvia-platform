import { runSql } from "@orvistra/testing/e2e";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";
import { goFromMenu, signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";
import { expect, test } from "./test";

const STAFF = "00000000-0000-4000-8000-0000000000f1";

/** Gifts as staff leave them from the admin (its own tests cover giving): credits with a note, and two workspaces. */
function give(ownerEmail: string, note: string): void {
  const account = `(SELECT m.account_id FROM account_members m JOIN users u ON u.id = m.user_id WHERE u.email = '${ownerEmail}' AND m.role = 'owner')`;
  runSql(
    { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR },
    `INSERT INTO account_gifts (id, account_id, feature, quantity, reason, message, given_by_id, given_at) VALUES
       (gen_random_uuid(), ${account}, 'aiCredits', 300, 'Test reason', '${note}', '${STAFF}', now()),
       (gen_random_uuid(), ${account}, 'workspaces', 2, 'Test reason', NULL, '${STAFF}', now() + interval '1 second');`,
  );
}

test.describe("gifts (docs/features/billing/gifts.md)", () => {
  test("an owner is told of gifts once, and finds them on the plan page", async ({ page }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await signUpAndVerify(page, owner, "Test Business 70");
    give(owner, "Thank you for your patience.");
    await page.reload();

    const notice = page.getByRole("dialog", { name: "Gifts for your account" });
    await expect(notice).toContainText("AI credits: 300");
    await expect(notice).toContainText("A note from our team");
    await expect(notice).toContainText("Thank you for your patience.");
    await expect(notice).toContainText("More workspaces: 2");
    await notice.getByRole("link", { name: "See your plan" }).click();

    // The plan page: the limit the gift raised, and the list.
    await expect(notice).toBeHidden();
    await expect(page.getByText("A gift from Orvistra: 2")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Gifts from Orvistra" })).toBeVisible();
    await expect(page.getByText("Thank you for your patience.")).toBeVisible();

    // Seen: not told again.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Gifts from Orvistra" })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("in Arabic", async ({ page }, testInfo) => {
    const owner = uniqueEmail(testInfo, "owner");
    await useArabic(page);
    await signUpAndVerify(page, owner, "Test Business 71", "ar");
    give(owner, "شكرًا لصبركم.");
    await page.reload();

    const notice = page.getByRole("dialog", { name: "هدايا لحسابك" });
    await expect(notice).toContainText("أرصدة الذكاء الاصطناعي: 300");
    await expect(notice).toContainText("شكرًا لصبركم.");
    await notice.getByRole("button", { name: "شكرًا" }).click();
    await expect(notice).toBeHidden();
    await goFromMenu(page, "الفوترة", "ar");
    await expect(page.getByRole("heading", { name: "هدايا من أورفيسترا" })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
  });
});
