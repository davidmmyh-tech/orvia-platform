import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/** A real picture drawn in the page, so thumbnails show something: the API reads the picture, not its name. */
async function picture(page: Page, name: string, colour: string) {
  const data = await page.evaluate((fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext("2d")!;
    context.fillStyle = fill;
    context.fillRect(0, 0, 640, 480);
    context.fillStyle = "#ffffff";
    context.fillRect(220, 140, 200, 200);
    return canvas.toDataURL("image/png").split(",")[1]!;
  }, colour);
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

const expectLoaded = (image: Locator) =>
  expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);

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

  test("an owner adds pictures from the library and by upload, sends them, and reuses one later (files-and-storage.md, Pictures in chat and the library)", async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 43");
    await page.getByRole("link", { name: "Chat" }).click();
    await page.getByRole("button", { name: "Add pictures" }).click();
    const dialog = page.getByRole("dialog", { name: "Add pictures" });
    await expect(dialog.getByText("This workspace has no files yet.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Add pictures" })).toBeDisabled();

    // Uploaded here: saved to the workspace's files, and already chosen.
    await dialog
      .locator('input[type="file"]')
      .setInputFiles([await picture(page, "tote.png", "#2563eb"), await picture(page, "mug.png", "#f59e0b")]);
    const tote = dialog.getByRole("checkbox", { name: "tote.png" });
    await expect(tote).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByText("2 of 4 chosen")).toBeVisible();
    await expectLoaded(tote.locator("img"));
    await page.screenshot({ path: testInfo.outputPath("library.png") });

    // One click takes a picture out again.
    await dialog.getByRole("checkbox", { name: "mug.png" }).click();
    await dialog.getByRole("button", { name: "Add 1 picture" }).click();
    await expect(dialog).toBeHidden();

    const added = page.getByRole("list", { name: "Pictures with this message" });
    await expect(added.getByRole("link", { name: "Open tote.png" })).toBeVisible();
    const box = page.getByRole("textbox", { name: "Message" });
    await box.fill("What do you see");
    await page.screenshot({ path: testInfo.outputPath("composer.png") });
    await box.press("Enter");
    await expect(page.getByText(/^Test reply: What do you see/)).toBeVisible();
    // The message keeps its picture, read through the API.
    await expectLoaded(page.getByRole("link", { name: "Open tote.png" }).locator("img"));
    await expect(added).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath("sent.png") });

    // Later: the same file is in the library, to use again; one already added is not offered twice.
    await page.getByRole("button", { name: "Add pictures" }).click();
    await dialog.getByRole("searchbox", { name: "Search by name" }).fill("mug");
    await expect(dialog.getByRole("checkbox", { name: "tote.png" })).toHaveCount(0);
    await dialog.getByRole("checkbox", { name: "mug.png" }).click();
    await dialog.getByRole("button", { name: "Add 1 picture" }).click();
    await page.getByRole("button", { name: "Add pictures" }).click();
    await expect(dialog.getByRole("checkbox", { name: "mug.png" })).toHaveAttribute("aria-disabled", "true");
    await expect(dialog.getByText("Already added.")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Remove mug.png" }).click();
    await expect(page.getByRole("button", { name: "Remove mug.png" })).toHaveCount(0);

    // The pictures are files like any other: on the Files page, and gone from the message once deleted there.
    await page.getByRole("link", { name: "Files", exact: true }).click();
    await page.getByRole("button", { name: "Remove tote.png" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByRole("button", { name: "Remove tote.png" })).toHaveCount(0);
    await page.getByRole("link", { name: "Chat", exact: true }).click();
    await page.getByRole("link", { name: "What do you see" }).click();
    await expect(page.getByRole("img", { name: "Picture removed" })).toBeVisible();
  });

  test("pictures work in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 44", "ar");
    await page.getByRole("link", { name: "المحادثة" }).click();
    await page.getByRole("button", { name: "إضافة صور" }).click();
    const dialog = page.getByRole("dialog", { name: "إضافة صور" });
    await dialog.locator('input[type="file"]').setInputFiles(await picture(page, "tote.png", "#2563eb"));
    await expect(dialog.getByRole("checkbox", { name: "tote.png" })).toHaveAttribute("aria-checked", "true");
    await expect(dialog.getByText("تم اختيار 1 من 4")).toBeVisible();
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await page.setViewportSize({ width: 390, height: 800 });
    await page.screenshot({ path: testInfo.outputPath("library-ar.png") });
    await dialog.getByRole("button", { name: "إضافة صورة واحدة" }).click();
    await expect(page.getByRole("list", { name: "الصور المرفقة بهذه الرسالة" })).toBeVisible();
    const box = page.getByRole("textbox", { name: "رسالة" });
    await box.fill("ماذا ترى");
    await box.press("Enter");
    await expect(page.getByText(/^Test reply: ماذا ترى/)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("sent-ar.png") });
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
