import type { Locator } from "@playwright/test";
import { expect, test } from "./test";
import { signUpAndVerify, useArabic } from "./journeys";
import { uniqueEmail } from "./outbox";

/** A real 8 by 8 PNG: the API reads the picture, not its name. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQY02OQ0rb5jw8zjAwFACvnYAGOwYtFAAAAAElFTkSuQmCC",
  "base64",
);
const png = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

/** The browser read the picture from the API: it is on screen, not a broken image. */
const expectLoaded = (image: Locator) =>
  expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);

test.describe("brand assets (docs/features/brand-assets.md)", () => {
  test("an owner sets up the brand: a colour, the fonts, a logo and a labelled photo, then frees the space", async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 60");
    // The storage in use, as the top bar's usage panel says it.
    const usage = page.getByRole("banner").getByRole("button", { name: /^AI credits: / });
    const storage = page.getByRole("dialog").getByRole("region", { name: "Storage" });
    await usage.click();
    const emptyStorage = await storage.innerText();
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Your brand" }).click();
    await expect(page.getByRole("heading", { name: "Your brand" })).toBeVisible();
    // An empty kit is the logo alone; this owner sets it up themselves.
    await expect(page.getByRole("group", { name: "Add your logo" })).toBeVisible();
    await page.getByRole("button", { name: "Set it up yourself" }).click();

    const colors = page.getByRole("region", { name: "Colours" });
    await colors.getByRole("button", { name: "Add a colour" }).click();
    const colorDialog = page.getByRole("dialog", { name: "Add a colour" });
    await colorDialog.getByLabel("Hex code").fill("navy");
    await colorDialog.getByRole("button", { name: "Save" }).click();
    await expect(colorDialog.getByText("Enter a hex code, such as #1A2B3C.")).toBeVisible();
    // Picked by eye: a click on the shade square writes a hex code.
    await colorDialog.getByRole("slider", { name: "Shade" }).click({ position: { x: 20, y: 20 } });
    await expect(colorDialog.getByLabel("Hex code")).toHaveValue(/^#[0-9A-F]{6}$/);
    await colorDialog.getByLabel("Hex code").fill("1a2b3c");
    await expect(colorDialog.getByTestId("brand-color-preview")).toHaveCSS("background-color", "rgb(26, 43, 60)");
    await colorDialog.getByLabel("Name (optional)").fill("Deep navy");
    await colorDialog.getByRole("combobox", { name: "Role" }).click();
    await page.getByRole("option", { name: "Main" }).click();
    await colorDialog.getByRole("button", { name: "Save" }).click();
    await expect(colorDialog).toBeHidden();
    await expect(colors.getByRole("button", { name: "Edit Deep navy" })).toBeVisible();
    await expect(colors.getByText("#1A2B3C")).toBeVisible();

    const fonts = page.getByRole("region", { name: "Fonts" });
    await fonts.getByRole("button", { name: "Edit fonts" }).click();
    await fonts.getByRole("combobox", { name: "Headings" }).click();
    await page.getByRole("option", { name: "Cairo" }).click();
    // The font is shown at work, and its file really loads.
    await expect(fonts.getByTestId("brand-font-sample-heading")).toHaveCSS("font-family", /Cairo/);
    await expect.poll(() => page.evaluate(() => document.fonts.check('700 24px "Cairo"'))).toBe(true);
    await fonts.getByRole("combobox", { name: "Body text" }).click();
    await page.getByRole("option", { name: "Another font" }).click();
    await fonts.getByLabel("Body text: Font name").fill("My Own Font");
    await fonts.getByRole("button", { name: "Save" }).click();
    await expect(fonts.getByText("My Own Font")).toBeVisible();
    await expect(fonts.getByText("Cairo")).toBeVisible();

    const logos = page.getByRole("region", { name: "Logos" });
    const main = logos.getByRole("group", { name: "Main logo" });
    await main.locator('input[type="file"]').setInputFiles(png("logo.png"));
    const logo = logos.getByRole("img", { name: "Main logo" });
    await expect(logo).toBeVisible();
    await expectLoaded(logo);
    await expect(logos.getByRole("button", { name: "Replace: Main logo" })).toBeVisible();

    const photos = page.getByRole("region", { name: "Photos" });
    await photos.locator('input[type="file"]').setInputFiles(png("tote.png"));
    await expectLoaded(photos.getByRole("img", { name: "tote.png" }));
    await expect(photos.getByText("Not labelled")).toBeVisible();
    await photos.getByRole("button", { name: "Edit tote.png" }).click();
    await photos.getByRole("combobox", { name: "What it shows" }).click();
    await page.getByRole("option", { name: "Lifestyle" }).click();
    await photos.getByRole("button", { name: "Save" }).click();
    // The form closed: the photo shows its label again.
    await expect(photos.getByRole("button", { name: "Edit tote.png" })).toBeVisible();
    await expect(photos.getByText("Lifestyle", { exact: true })).toBeVisible();

    // The top bar now counts the two files; it opens the workspace's files.
    await usage.click();
    await expect(storage).not.toHaveText(emptyStorage);
    await storage.getByRole("link", { name: "Open files" }).click();
    await expect(page.getByRole("heading", { name: "Files" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(2);
    await page.getByRole("button", { name: "Remove tote.png" }).click();
    const dialog = page.getByRole("dialog", { name: "Remove this file?" });
    await dialog.getByRole("button", { name: "Remove file" }).click();
    await expect(page.getByRole("link", { name: "Download tote.png" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(1);

    // The brand is all there after a reload; the photo is gone.
    await page.getByRole("link", { name: "Your brand" }).click();
    await page.reload();
    await expect(page.getByRole("region", { name: "Colours" }).getByText("Deep navy")).toBeVisible();
    await expect(page.getByRole("region", { name: "Fonts" }).getByText("Cairo")).toBeVisible();
    await expectLoaded(page.getByRole("region", { name: "Logos" }).getByRole("img", { name: "Main logo" }));
    await expect(page.getByText("No photos yet.")).toBeVisible();
  });

  test("works in Arabic", async ({ page }, testInfo) => {
    await useArabic(page);
    await signUpAndVerify(page, uniqueEmail(testInfo, "owner"), "Test Business 61", "ar");
    await page.getByRole("link", { name: "علامتك" }).click();
    await expect(page.getByRole("heading", { name: "علامتك" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    await page.getByRole("button", { name: "ظبّطها بنفسك" }).click();
    const colors = page.getByRole("region", { name: "الألوان" });
    await colors.getByRole("button", { name: "ضيف لون" }).click();
    const colorDialog = page.getByRole("dialog", { name: "ضيف لون" });
    await colorDialog.getByRole("button", { name: "احفظ" }).click();
    await expect(colorDialog.getByLabel("كود اللون")).toHaveAttribute("aria-invalid", "true");
    // The picker is the same way round in Arabic, with its names translated.
    await expect(colorDialog.getByRole("slider", { name: "تدرّج اللون" })).toBeVisible();
    await colorDialog.getByLabel("كود اللون").fill("#C9A227");
    await colorDialog.getByRole("combobox", { name: "الدور" }).click();
    await page.getByRole("option", { name: "مميز" }).click();
    await colorDialog.getByRole("button", { name: "احفظ" }).click();
    await expect(colorDialog).toBeHidden();
    await expect(colors.getByRole("button", { name: "عدّل #C9A227" })).toBeVisible();
    await expect(colors.getByText("مميز")).toBeVisible();

    const logos = page.getByRole("region", { name: "الشعارات" });
    await logos.getByRole("group", { name: "شعار الخلفيات الغامقة" }).locator('input[type="file"]').setInputFiles(png("logo.png"));
    await expectLoaded(logos.getByRole("img", { name: "شعار الخلفيات الغامقة" }));

    await page.getByRole("link", { name: "الملفات", exact: true }).click();
    await expect(page.getByRole("heading", { name: "الملفات" })).toBeVisible();
    await expect(page.getByText("شعار", { exact: true })).toBeVisible();
  });
});
