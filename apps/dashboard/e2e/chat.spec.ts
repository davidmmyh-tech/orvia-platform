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
    // In the side bar only Chat is current, not Home, whose path every workspace page starts with.
    await expect(page.getByRole("link", { name: "Chat", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("link", { name: "Home", exact: true })).not.toHaveAttribute("aria-current", "page");

    await box.fill("And for summer");
    await box.press("Enter");
    await expect(page.getByText("Test reply: And for summer")).toBeVisible();

    await page.reload();
    await expect(page.getByText("Test reply: And for summer")).toBeVisible();
    await page.getByRole("button", { name: "Delete conversation" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("No conversations yet.")).toBeVisible();
  });

  test("an owner rates a reply, then reports it with a note; the rating stays after a reload (docs/features/output-feedback.md)", async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 42");
    await page.getByRole("link", { name: "Chat" }).click();
    const box = page.getByRole("textbox", { name: "Message" });
    await box.fill("A caption for spring");
    await box.press("Enter");
    await expect(page.getByText("Test reply: A caption for spring")).toBeVisible();

    const good = page.getByRole("button", { name: "Good reply", exact: true });
    await good.click();
    await expect(good).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Report", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Send report" }).click();
    await expect(dialog.getByRole("combobox", { name: "What is wrong" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await dialog.getByRole("combobox", { name: "What is wrong" }).click();
    await page.getByRole("option", { name: "Off brand or off voice" }).click();
    await dialog.getByLabel("Notes (optional)").fill("Too formal for us.");
    await dialog.getByRole("button", { name: "Send report" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Reported" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Not a good reply" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.reload();
    await expect(page.getByRole("button", { name: "Not a good reply" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByRole("button", { name: "Reported" }).click();
    await expect(page.getByRole("dialog").getByLabel("Notes (optional)")).toHaveValue(
      "Too formal for us.",
    );
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 41", "ar");
    await page.getByRole("link", { name: "المحادثة" }).click();
    const box = page.getByRole("textbox", { name: "رسالة" });
    await box.fill("أفكار للربيع");
    await box.press("Enter");
    await expect(page.getByText("Test reply: أفكار للربيع")).toBeVisible();
    const good = page.getByRole("button", { name: "رد جيد" });
    await good.click();
    await expect(good).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "إبلاغ" }).click();
    await expect(page.getByRole("dialog").getByRole("combobox", { name: "ما الخطأ" })).toBeVisible();
  });
});
