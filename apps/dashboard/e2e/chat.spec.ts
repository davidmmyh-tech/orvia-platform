import { expect, test } from "./test";
import { signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

test.describe("chat (docs/features/ai-and-chat.md)", () => {
  test("an owner starts a conversation, reads the reply as it is written, and sees the credits it used", async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 40");
    await page.getByRole("link", { name: "Chat" }).click();
    await expect(page.getByRole("heading", { name: "What should your team work on?" })).toBeVisible();

    const box = page.getByRole("textbox", { name: "Message" });
    await box.fill("Ideas for spring");
    await box.press("Enter");
    // The simulated model replies "Test reply: <your message>", a word at a time.
    await expect(page.getByText("Test reply: Ideas for spring")).toBeVisible();
    await expect(page.getByText(/^Credits used: \d+$/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Ideas for spring" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await box.fill("And for summer");
    await box.press("Enter");
    await expect(page.getByText("Test reply: And for summer")).toBeVisible();

    await page.reload();
    await expect(page.getByText("Test reply: And for summer")).toBeVisible();
    await page.getByRole("button", { name: "Delete conversation" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("No conversations yet.")).toBeVisible();
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 41", "ar");
    await page.getByRole("link", { name: "المحادثة" }).click();
    const box = page.getByRole("textbox", { name: "رسالة" });
    await box.fill("أفكار للربيع");
    await box.press("Enter");
    await expect(page.getByText("Test reply: أفكار للربيع")).toBeVisible();
  });
});
